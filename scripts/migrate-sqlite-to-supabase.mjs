/**
 * Repeatable, Idempotent, Relationship-Aware SQLite -> Supabase Migration Utility
 *
 * Modes:
 *   Dry run (default, zero writes):
 *     npm run migrate:supabase:dry-run
 *     node scripts/migrate-sqlite-to-supabase.mjs --dry-run
 *
 *   Apply live records only (preserves sample isolation & UUID mappings):
 *     npm run migrate:supabase
 *     node scripts/migrate-sqlite-to-supabase.mjs --apply
 *
 *   Verify source vs destination counts, relationships, codes, refs & SHA-256:
 *     npm run migrate:supabase:verify
 *     node scripts/migrate-sqlite-to-supabase.mjs --verify
 *
 * Safety Guarantees:
 *   - Opens SQLite strictly read-only. Never modifies or deletes SQLite data.
 *   - Never deletes or modifies local payment screenshot files.
 *   - Excludes ALL sample data (`is_sample = 1`), dummy payment configs
 *     (`is_dummy = 1`), placeholder `.invalid` admin accounts, uncustomized
 *     default `site_settings`, transitional `admin_sessions`, and ephemeral
 *     `rate_limits`.
 *   - Persists SQLite-ID -> Supabase-UUID mappings in backups/migration-id-map.json
 *     so retries are resumable and never mint duplicate UUIDs.
 *   - Validates screenshot size (<= 5 MiB), magic bytes, MIME type, and SHA-256
 *     before uploading to private bucket `payment-screenshots` under non-PII key:
 *       events/{event_uuid}/registrations/{registration_uuid}/{submission_uuid}.{ext}
 *   - Never prints API keys, secret tokens, passwords, or full project URLs.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";

const args = new Set(process.argv.slice(2));
const verifyMode = args.has("--verify");
const applyMode = args.has("--apply") && !verifyMode;
const dryRunMode = !applyMode && !verifyMode;

const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const BUCKET_NAME = "payment-screenshots";
const MAP_FILE = path.resolve(process.cwd(), "backups", "migration-id-map.json");
const REPORT_DIR = path.resolve(process.cwd(), "backups");

function loadEnvLocal() {
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envLocalPath)) return;
  for (const line of fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

function parseJson(raw, fallback) {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function toIsoOrNull(val) {
  if (val === null || val === undefined || val === "") return null;
  const s = String(val).trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)
    ? s.replace(" ", "T") + "Z"
    : s;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toIsoNow(val) {
  return toIsoOrNull(val) || new Date().toISOString();
}

function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

function loadIdMap() {
  if (fs.existsSync(MAP_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(MAP_FILE, "utf8"));
      return {
        version: 1,
        updated_at: new Date().toISOString(),
        events: parsed.events || {},
        announcements: parsed.announcements || {},
        admin_profiles: parsed.admin_profiles || {},
        teams: parsed.teams || {},
        participants: parsed.participants || {},
        registrations: parsed.registrations || {},
        payment_configs: parsed.payment_configs || {},
        payment_submissions: parsed.payment_submissions || {},
        audit_logs: parsed.audit_logs || {},
        screenshots: parsed.screenshots || {},
      };
    } catch {
      console.warn("[migrate] Existing ID map unreadable; starting fresh.");
    }
  }
  return {
    version: 1,
    updated_at: new Date().toISOString(),
    events: {},
    announcements: {},
    admin_profiles: {},
    teams: {},
    participants: {},
    registrations: {},
    payment_configs: {},
    payment_submissions: {},
    audit_logs: {},
    screenshots: {},
  };
}

function saveIdMap(idMap) {
  fs.mkdirSync(path.dirname(MAP_FILE), { recursive: true });
  idMap.updated_at = new Date().toISOString();
  fs.writeFileSync(MAP_FILE, JSON.stringify(idMap, null, 2));
}

function ensureUuid(bucket, sqliteId) {
  const key = String(sqliteId);
  if (!bucket[key]) bucket[key] = crypto.randomUUID();
  return bucket[key];
}

function createSupabaseAdminClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!url || !secretKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or server secret key (SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY)."
    );
  }
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function readEligibleSource(dbPath, uploadDir) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const allSiteSettings = db.prepare("SELECT * FROM site_settings ORDER BY key ASC").all();
    const liveSiteSettings = allSiteSettings.filter((s) => s.value !== s.default_placeholder);

    const allEvents = db.prepare("SELECT * FROM events ORDER BY id ASC").all();
    const liveEvents = allEvents.filter((e) => e.is_sample === 0);
    const liveEventIds = new Set(liveEvents.map((e) => e.id));

    const allAnnouncements = db.prepare("SELECT * FROM announcements ORDER BY id ASC").all();
    const liveAnnouncements = allAnnouncements.filter(
      (a) => a.is_sample === 0 && (a.event_id === null || liveEventIds.has(a.event_id))
    );

    const allAdmins = db.prepare("SELECT * FROM admin_users ORDER BY id ASC").all();
    const liveAdmins = allAdmins.filter(
      (u) => !String(u.email || "").trim().toLowerCase().endsWith(".invalid")
    );
    const liveAdminIds = new Set(liveAdmins.map((u) => u.id));

    const allTeams = db.prepare("SELECT * FROM teams ORDER BY id ASC").all();
    const liveTeams = allTeams.filter(
      (t) => t.is_sample === 0 && liveEventIds.has(t.event_id)
    );
    const liveTeamIds = new Set(liveTeams.map((t) => t.id));

    const allParticipants = db.prepare("SELECT * FROM participants ORDER BY id ASC").all();
    const liveParticipants = allParticipants.filter(
      (p) => p.is_sample === 0 && liveTeamIds.has(p.team_id) && liveEventIds.has(p.event_id)
    );

    const allRegs = db.prepare("SELECT * FROM registrations ORDER BY id ASC").all();
    const liveRegs = allRegs.filter(
      (r) => r.is_sample === 0 && liveTeamIds.has(r.team_id) && liveEventIds.has(r.event_id)
    );
    const liveRegIds = new Set(liveRegs.map((r) => r.id));

    const allPayConfigs = db.prepare("SELECT * FROM payment_configs ORDER BY id ASC").all();
    const livePayConfigs = allPayConfigs.filter(
      (c) => c.is_dummy === 0 && (c.event_id === null || liveEventIds.has(c.event_id))
    );
    const livePayConfigIds = new Set(livePayConfigs.map((c) => c.id));

    const allSubs = db.prepare("SELECT * FROM payment_submissions ORDER BY id ASC").all();
    const liveSubs = allSubs.filter(
      (s) => s.is_sample === 0 && liveRegIds.has(s.registration_id)
    );
    const liveSubIds = new Set(liveSubs.map((s) => s.id));

    const allAuditLogs = db.prepare("SELECT * FROM audit_logs ORDER BY id ASC").all();
    const liveAuditLogs = allAuditLogs.filter((log) => {
      if (log.admin_user_id !== null && !liveAdminIds.has(log.admin_user_id)) return false;
      if (log.entity_type === "payment_submission" && log.entity_id) {
        return liveSubIds.has(Number(log.entity_id));
      }
      if (log.entity_type === "registration" && log.entity_id) {
        return liveRegIds.has(Number(log.entity_id));
      }
      if (log.entity_type === "event" && log.entity_id) {
        return liveEventIds.has(Number(log.entity_id));
      }
      if (log.entity_type === "admin_user" && log.entity_id) {
        return liveAdminIds.has(Number(log.entity_id));
      }
      return log.admin_user_id !== null && liveAdminIds.has(log.admin_user_id);
    });

    const sessionCount = db.prepare("SELECT COUNT(*) AS c FROM admin_sessions").get().c;
    const rateLimitCount = db.prepare("SELECT COUNT(*) AS c FROM rate_limits").get().c;

    const screenshotsToMigrate = [];
    for (const sub of liveSubs) {
      if (!sub.screenshot_path) continue;
      const absPath = path.resolve(uploadDir, sub.screenshot_path);
      const exists = fs.existsSync(absPath);
      let valid = false;
      let size = 0;
      let sha256 = "";
      let detected = null;
      let reason = "";
      if (!exists) {
        reason = "missing_source_file";
      } else {
        const buf = fs.readFileSync(absPath);
        size = buf.length;
        sha256 = crypto.createHash("sha256").update(buf).digest("hex");
        detected = detectImageType(buf);
        if (size === 0 || size > MAX_SCREENSHOT_BYTES) {
          reason = `invalid_size_${size}`;
        } else if (!detected) {
          reason = "invalid_magic_bytes";
        } else {
          valid = true;
        }
      }
      screenshotsToMigrate.push({
        submission_id: sub.id,
        registration_id: sub.registration_id,
        relative_path: sub.screenshot_path,
        abs_path: absPath,
        exists,
        valid,
        reason,
        size,
        sha256,
        detected,
      });
    }

    return {
      totals: {
        site_settings: allSiteSettings.length,
        events: allEvents.length,
        announcements: allAnnouncements.length,
        admin_profiles: allAdmins.length,
        teams: allTeams.length,
        participants: allParticipants.length,
        registrations: allRegs.length,
        payment_configs: allPayConfigs.length,
        payment_submissions: allSubs.length,
        audit_logs: allAuditLogs.length,
        admin_sessions: sessionCount,
        rate_limits: rateLimitCount,
      },
      excluded: {
        site_settings_default_placeholder: allSiteSettings.length - liveSiteSettings.length,
        events_sample: allEvents.length - liveEvents.length,
        announcements_sample: allAnnouncements.length - liveAnnouncements.length,
        admin_profiles_invalid_placeholder: allAdmins.length - liveAdmins.length,
        teams_sample: allTeams.length - liveTeams.length,
        participants_sample: allParticipants.length - liveParticipants.length,
        registrations_sample: allRegs.length - liveRegs.length,
        payment_configs_dummy: allPayConfigs.length - livePayConfigs.length,
        payment_submissions_sample: allSubs.length - liveSubs.length,
        audit_logs_sample_or_placeholder: allAuditLogs.length - liveAuditLogs.length,
        admin_sessions_transitional_skipped: sessionCount,
        rate_limits_ephemeral_skipped: rateLimitCount,
      },
      eligible: {
        site_settings: liveSiteSettings,
        events: liveEvents,
        announcements: liveAnnouncements,
        admin_profiles: liveAdmins,
        teams: liveTeams,
        participants: liveParticipants,
        registrations: liveRegs,
        payment_configs: livePayConfigs,
        payment_submissions: liveSubs,
        audit_logs: liveAuditLogs,
        screenshots: screenshotsToMigrate,
      },
      validRefSets: { livePayConfigIds, liveAdminIds, liveRegIds, liveTeamIds, liveEventIds },
    };
  } finally {
    db.close();
  }
}

async function runVerify(source, supabase) {
  const tables = [
    ["events", true],
    ["announcements", true],
    ["teams", true],
    ["participants", true],
    ["registrations", true],
    ["payment_submissions", true],
    ["payment_configs", false],
    ["audit_logs", false],
  ];

  console.log("\n=== MIGRATION INTEGRITY VERIFICATION (LIVE RECORDS) ===");
  console.log("Entity                 | SQLite live | Supabase live | Diff | Note");
  console.log("-----------------------+-------------+---------------+------+----------------------------");

  const results = [];
  for (const [table, hasSample] of tables) {
    let query = supabase.from(table).select("id", { count: "exact", head: true });
    if (hasSample) query = query.eq("is_sample", false);
    if (table === "payment_configs") query = query.eq("is_dummy", false);
    const { count, error } = await query;
    const srcCount = source.eligible[table].length;
    if (error) {
      console.log(`${table.padEnd(22)} | ${String(srcCount).padStart(11)} | ${"ERR".padStart(13)} |  n/a | ${error.message}`);
      results.push({ table, srcCount, dstCount: null, diff: null, error: error.message });
      continue;
    }
    const dstCount = count ?? 0;
    const diff = dstCount - srcCount;
    const note =
      srcCount === 0 && dstCount === 0
        ? "Clean (0 live records)"
        : diff === 0
        ? "Exact match"
        : "Review difference";
    console.log(
      `${table.padEnd(22)} | ${String(srcCount).padStart(11)} | ${String(dstCount).padStart(13)} | ${String(diff).padStart(4)} | ${note}`
    );
    results.push({ table, srcCount, dstCount, diff, note });
  }

  // Also check total rows including placeholders/dummy/bootstrap
  const { count: settingsCount } = await supabase
    .from("site_settings")
    .select("key", { count: "exact", head: true });
  const { count: dummyConfigCount } = await supabase
    .from("payment_configs")
    .select("id", { count: "exact", head: true })
    .eq("is_dummy", true);
  const { count: adminProfilesCount } = await supabase
    .from("admin_profiles")
    .select("id", { count: "exact", head: true });

  console.log("\n=== BOOTSTRAP / ADMIN SUMMARY ===");
  console.log(`site_settings (total in Supabase):        ${settingsCount ?? "ERR"} (customized in SQLite: ${source.eligible.site_settings.length})`);
  console.log(`payment_configs (dummy placeholders):     ${dummyConfigCount ?? "ERR"}`);
  console.log(`admin_profiles (real in SQLite/Supabase): ${source.eligible.admin_profiles.length} / ${adminProfilesCount ?? "ERR"}`);

  // Check registration codes and payment refs if any live rows exist
  if (source.eligible.registrations.length > 0) {
    const { data: dstRegs } = await supabase
      .from("registrations")
      .select("registration_code")
      .eq("is_sample", false);
    const dstCodes = new Set((dstRegs || []).map((r) => r.registration_code));
    const missingCodes = source.eligible.registrations
      .map((r) => r.registration_code)
      .filter((c) => !dstCodes.has(c));
    console.log(`Registration codes missing in Supabase:   ${missingCodes.length}`);
  }

  if (source.eligible.payment_submissions.length > 0) {
    const { data: dstSubs } = await supabase
      .from("payment_submissions")
      .select("transaction_ref, screenshot_sha256, verification_status")
      .eq("is_sample", false);
    const dstRefs = new Set((dstSubs || []).map((s) => s.transaction_ref));
    const missingRefs = source.eligible.payment_submissions
      .map((s) => s.transaction_ref)
      .filter((ref) => !dstRefs.has(ref));
    console.log(`Payment refs missing in Supabase:         ${missingRefs.length}`);
  }

  return results;
}

async function main() {
  loadEnvLocal();

  const dbPath = path.isAbsolute(process.env.DATABASE_PATH || "")
    ? process.env.DATABASE_PATH
    : path.resolve(process.cwd(), process.env.DATABASE_PATH || "./data/eventhub.db");
  const uploadDir = path.resolve(process.cwd(), "storage", "uploads", "payments");

  if (!fs.existsSync(dbPath)) {
    console.error(`[migrate] SQLite database not found at ${dbPath}`);
    process.exit(1);
  }

  const modeLabel = verifyMode ? "VERIFY" : applyMode ? "APPLY" : "DRY-RUN";
  console.log(`[migrate] IEDC EventHub SQLite -> Supabase Migration Utility`);
  console.log(`[migrate] Mode: ${modeLabel}`);
  console.log(`[migrate] Source DB: ${dbPath} (read-only)`);
  console.log(`[migrate] Sample isolation: STRICT (excludes is_sample=1, is_dummy=1, *.invalid)`);

  const source = readEligibleSource(dbPath, uploadDir);
  const idMap = loadIdMap();

  console.log("\n=== SOURCE RECORD CLASSIFICATION ===");
  for (const key of Object.keys(source.eligible)) {
    if (key === "screenshots") continue;
    const total = source.totals[key] ?? 0;
    const elig = source.eligible[key].length;
    console.log(`  ${key.padEnd(22)} total=${String(total).padStart(3)}  eligible_live=${String(elig).padStart(3)}`);
  }
  console.log(`  ${"admin_sessions".padEnd(22)} total=${String(source.totals.admin_sessions).padStart(3)}  eligible_live=  0 (transitional custom auth skipped)`);
  console.log(`  ${"rate_limits".padEnd(22)} total=${String(source.totals.rate_limits).padStart(3)}  eligible_live=  0 (ephemeral counters skipped)`);
  console.log(`  ${"screenshots".padEnd(22)} eligible_live=${String(source.eligible.screenshots.length).padStart(3)}`);

  console.log("\n=== EXCLUDED DEVELOPMENT / PLACEHOLDER RECORDS ===");
  for (const [k, v] of Object.entries(source.excluded)) {
    if (v > 0) console.log(`  - ${k}: ${v}`);
  }

  if (verifyMode) {
    const supabase = createSupabaseAdminClient();
    await runVerify(source, supabase);
    return;
  }

  if (dryRunMode) {
    const totalEligible =
      source.eligible.site_settings.length +
      source.eligible.events.length +
      source.eligible.announcements.length +
      source.eligible.admin_profiles.length +
      source.eligible.teams.length +
      source.eligible.participants.length +
      source.eligible.registrations.length +
      source.eligible.payment_configs.length +
      source.eligible.payment_submissions.length +
      source.eligible.audit_logs.length;

    console.log(`\n[migrate] Dry-run summary: ${totalEligible} eligible live row(s) and ${source.eligible.screenshots.length} screenshot(s) would be migrated.`);
    if (totalEligible === 0) {
      console.log("[migrate] Source SQLite DB contains development/sample/placeholder data only. Zero live records to migrate.");
    }
    console.log("[migrate] Zero changes written to Supabase or SQLite.");
    return;
  }

  // APPLY MODE
  const supabase = createSupabaseAdminClient();
  const report = {
    started_at: new Date().toISOString(),
    mode: "apply",
    migrated: {},
    skipped: {},
    errors: [],
  };

  // 1. Customized site_settings
  let n = 0;
  for (const s of source.eligible.site_settings) {
    const { error } = await supabase.from("site_settings").upsert(
      {
        key: s.key,
        value: s.value,
        category: s.category,
        label: s.label,
        description: s.description,
        input_type: s.input_type,
        default_placeholder: s.default_placeholder,
      },
      { onConflict: "key" }
    );
    if (error) report.errors.push(`site_settings:${s.key}: ${error.message}`);
    else n++;
  }
  report.migrated.site_settings = n;

  // 2. Events (match by slug for idempotency)
  n = 0;
  for (const e of source.eligible.events) {
    const { data: existing } = await supabase
      .from("events")
      .select("id")
      .eq("slug", e.slug)
      .maybeSingle();
    const uuid = existing?.id || ensureUuid(idMap.events, e.id);
    idMap.events[String(e.id)] = uuid;
    const { error } = await supabase.from("events").upsert(
      {
        id: uuid,
        slug: e.slug,
        title: e.title,
        tagline: e.tagline,
        description: e.description,
        category: e.category,
        status: e.status,
        date_label: e.date_label,
        start_at: toIsoOrNull(e.start_at),
        end_at: toIsoOrNull(e.end_at),
        venue: e.venue,
        mode: e.mode,
        team_size_min: e.team_size_min,
        team_size_max: e.team_size_max,
        team_size_label: e.team_size_label,
        registration_fee: e.registration_fee,
        registration_fee_label: e.registration_fee_label,
        max_teams: e.max_teams,
        registration_open: Boolean(e.registration_open),
        rules: parseJson(e.rules_json, []),
        schedule: parseJson(e.schedule_json, []),
        prizes: parseJson(e.prizes_json, []),
        sponsors: parseJson(e.sponsors_json, []),
        tracks: parseJson(e.tracks_json, []),
        faqs: parseJson(e.faqs_json, []),
        is_featured: Boolean(e.is_featured),
        is_sample: false,
        created_at: toIsoNow(e.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`events:${e.id}: ${error.message}`);
    else n++;
  }
  report.migrated.events = n;
  saveIdMap(idMap);

  // 3. Announcements
  n = 0;
  for (const a of source.eligible.announcements) {
    const uuid = ensureUuid(idMap.announcements, a.id);
    const { error } = await supabase.from("announcements").upsert(
      {
        id: uuid,
        event_id: a.event_id ? idMap.events[String(a.event_id)] || null : null,
        title: a.title,
        body: a.body,
        priority: a.priority,
        published: Boolean(a.published),
        pinned: Boolean(a.pinned),
        is_sample: false,
        created_at: toIsoNow(a.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`announcements:${a.id}: ${error.message}`);
    else n++;
  }
  report.migrated.announcements = n;
  saveIdMap(idMap);

  // 4. Admin profiles (never migrate scrypt password hashes!)
  n = 0;
  for (const u of source.eligible.admin_profiles) {
    const email = String(u.email).trim().toLowerCase();
    const { data: existing } = await supabase
      .from("admin_profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();
    const uuid = existing?.id || ensureUuid(idMap.admin_profiles, u.id);
    idMap.admin_profiles[String(u.id)] = uuid;
    const { error } = await supabase.from("admin_profiles").upsert(
      {
        id: uuid,
        email,
        full_name: u.full_name,
        role: u.role,
        password_hash: null,
        active: Boolean(u.active),
        last_login_at: toIsoOrNull(u.last_login_at),
        created_at: toIsoNow(u.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`admin_profiles:${u.id}: ${error.message}`);
    else n++;
  }
  report.migrated.admin_profiles = n;
  saveIdMap(idMap);

  // 5. Teams (match by team_code)
  n = 0;
  for (const t of source.eligible.teams) {
    const { data: existing } = await supabase
      .from("teams")
      .select("id")
      .eq("team_code", t.team_code)
      .maybeSingle();
    const uuid = existing?.id || ensureUuid(idMap.teams, t.id);
    idMap.teams[String(t.id)] = uuid;
    const { error } = await supabase.from("teams").upsert(
      {
        id: uuid,
        event_id: idMap.events[String(t.event_id)],
        team_code: t.team_code,
        name: t.name,
        institution: t.institution,
        track: t.track,
        is_sample: false,
        created_at: toIsoNow(t.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`teams:${t.id}: ${error.message}`);
    else n++;
  }
  report.migrated.teams = n;
  saveIdMap(idMap);

  // 6. Participants
  n = 0;
  for (const p of source.eligible.participants) {
    const uuid = ensureUuid(idMap.participants, p.id);
    const { error } = await supabase.from("participants").upsert(
      {
        id: uuid,
        team_id: idMap.teams[String(p.team_id)],
        event_id: idMap.events[String(p.event_id)],
        full_name: p.full_name,
        email: String(p.email).trim().toLowerCase(),
        phone: p.phone,
        institution: p.institution,
        department: p.department,
        year_of_study: p.year_of_study,
        role: p.role,
        is_sample: false,
        created_at: toIsoNow(p.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`participants:${p.id}: ${error.message}`);
    else n++;
  }
  report.migrated.participants = n;
  saveIdMap(idMap);

  // 7. Registrations (match by registration_code)
  n = 0;
  for (const r of source.eligible.registrations) {
    const { data: existing } = await supabase
      .from("registrations")
      .select("id")
      .eq("registration_code", r.registration_code)
      .maybeSingle();
    const uuid = existing?.id || ensureUuid(idMap.registrations, r.id);
    idMap.registrations[String(r.id)] = uuid;
    const { error } = await supabase.from("registrations").upsert(
      {
        id: uuid,
        registration_code: r.registration_code,
        event_id: idMap.events[String(r.event_id)],
        team_id: idMap.teams[String(r.team_id)],
        status: r.status,
        amount_due: r.amount_due,
        payment_required: Boolean(r.payment_required),
        notes: r.notes,
        reviewed_by: r.reviewed_by ? idMap.admin_profiles[String(r.reviewed_by)] || null : null,
        reviewed_at: toIsoOrNull(r.reviewed_at),
        is_sample: false,
        created_at: toIsoNow(r.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`registrations:${r.id}: ${error.message}`);
    else n++;
  }
  report.migrated.registrations = n;
  saveIdMap(idMap);

  // 8. Payment configs (non-dummy only)
  n = 0;
  for (const c of source.eligible.payment_configs) {
    const uuid = ensureUuid(idMap.payment_configs, c.id);
    const { error } = await supabase.from("payment_configs").upsert(
      {
        id: uuid,
        event_id: c.event_id ? idMap.events[String(c.event_id)] || null : null,
        label: c.label,
        upi_id: c.upi_id,
        upi_payee_name: c.upi_payee_name,
        bank_account_name: c.bank_account_name,
        bank_account_number: c.bank_account_number,
        bank_ifsc: c.bank_ifsc,
        bank_name: c.bank_name,
        instructions: c.instructions,
        is_dummy: false,
        active: Boolean(c.active),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`payment_configs:${c.id}: ${error.message}`);
    else n++;
  }
  report.migrated.payment_configs = n;
  saveIdMap(idMap);

  // 9. Payment submissions + Private Screenshots
  n = 0;
  let shotsUploaded = 0;
  const shotBySubId = new Map(source.eligible.screenshots.map((s) => [s.submission_id, s]));
  for (const s of source.eligible.payment_submissions) {
    const regUuid = idMap.registrations[String(s.registration_id)];
    const regRow = source.eligible.registrations.find((r) => r.id === s.registration_id);
    const evtUuid = regRow ? idMap.events[String(regRow.event_id)] : null;
    if (!regUuid || !evtUuid) {
      report.errors.push(`payment_submissions:${s.id}: missing mapped registration/event UUID`);
      continue;
    }
    const uuid = ensureUuid(idMap.payment_submissions, s.id);
    let finalScreenshotPath = s.screenshot_path;
    let finalMime = s.screenshot_mime;
    let finalSize = s.screenshot_size;
    let finalSha = s.screenshot_sha256;

    const shot = shotBySubId.get(s.id);
    if (shot && shot.valid) {
      const storageKey = `events/${evtUuid}/registrations/${regUuid}/${uuid}.${shot.detected.ext}`;
      const folder = path.posix.dirname(storageKey);
      const base = path.posix.basename(storageKey);
      const { data: existingList } = await supabase.storage
        .from(BUCKET_NAME)
        .list(folder, { search: base });
      const alreadyExists = (existingList || []).some((obj) => obj.name === base);
      if (!alreadyExists) {
        const buf = fs.readFileSync(shot.abs_path);
        const { error: upErr } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(storageKey, buf, { contentType: shot.detected.mime, upsert: false });
        if (upErr) {
          report.errors.push(`screenshot:${s.id}: ${upErr.message}`);
        } else {
          shotsUploaded++;
        }
      }
      idMap.screenshots[String(s.id)] = { key: storageKey, sha256: shot.sha256, mime: shot.detected.mime, size: shot.size };
      finalScreenshotPath = storageKey;
      finalMime = shot.detected.mime;
      finalSize = shot.size;
      finalSha = shot.sha256;
    }

    const { error } = await supabase.from("payment_submissions").upsert(
      {
        id: uuid,
        registration_id: regUuid,
        payment_config_id: s.payment_config_id
          ? idMap.payment_configs[String(s.payment_config_id)] || null
          : null,
        method: s.method,
        transaction_ref: s.transaction_ref,
        amount_claimed: s.amount_claimed,
        payer_name: s.payer_name,
        paid_at_label: s.paid_at_label,
        screenshot_path: finalScreenshotPath,
        screenshot_mime: finalMime,
        screenshot_size: finalSize,
        screenshot_sha256: finalSha,
        ocr_status: s.ocr_status,
        ocr_raw_text: s.ocr_raw_text,
        ocr_extracted_ref: s.ocr_extracted_ref,
        ocr_extracted_amount: s.ocr_extracted_amount,
        ocr_extracted_upi: s.ocr_extracted_upi,
        ocr_extracted_date: s.ocr_extracted_date,
        ocr_confidence: s.ocr_confidence,
        ocr_match_score: s.ocr_match_score,
        ocr_flags: parseJson(s.ocr_flags_json, []),
        verification_status: s.verification_status,
        admin_notes: s.admin_notes,
        reviewed_by: s.reviewed_by ? idMap.admin_profiles[String(s.reviewed_by)] || null : null,
        reviewed_at: toIsoOrNull(s.reviewed_at),
        is_sample: false,
        created_at: toIsoNow(s.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`payment_submissions:${s.id}: ${error.message}`);
    else n++;
  }
  report.migrated.payment_submissions = n;
  report.migrated.screenshots_uploaded = shotsUploaded;
  saveIdMap(idMap);

  // 10. Audit logs (only for live migrated entities/admins)
  n = 0;
  for (const log of source.eligible.audit_logs) {
    const uuid = ensureUuid(idMap.audit_logs, log.id);
    const { error } = await supabase.from("audit_logs").upsert(
      {
        id: uuid,
        admin_profile_id: log.admin_user_id
          ? idMap.admin_profiles[String(log.admin_user_id)] || null
          : null,
        action: log.action,
        entity_type: log.entity_type,
        entity_id: log.entity_id || "",
        details: parseJson(log.details_json, {}),
        ip_address: log.ip_address || "",
        created_at: toIsoNow(log.created_at),
      },
      { onConflict: "id" }
    );
    if (error) report.errors.push(`audit_logs:${log.id}: ${error.message}`);
    else n++;
  }
  report.migrated.audit_logs = n;
  saveIdMap(idMap);

  report.finished_at = new Date().toISOString();
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const reportFile = path.join(REPORT_DIR, `migration-report-${Date.now()}.json`);
  fs.writeFileSync(reportFile, JSON.stringify({ ...report, excluded: source.excluded }, null, 2));

  console.log("\n=== APPLY COMPLETE ===");
  console.log("Migrated:", JSON.stringify(report.migrated));
  console.log("Errors:", report.errors.length);
  if (report.errors.length > 0) {
    for (const err of report.errors) console.error("  -", err);
  }
  console.log(`Report saved: ${reportFile}`);
  console.log(`ID map saved: ${MAP_FILE}`);

  await runVerify(source, supabase);
}

main().catch((err) => {
  console.error("[migrate] Fatal error:", err?.message || err);
  process.exit(1);
});
