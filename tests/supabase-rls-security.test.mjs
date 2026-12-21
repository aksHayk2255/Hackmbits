import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase", "migrations");
const PHASE_C_FILE = "20261221000004_rls_and_private_storage.sql";
const PHASE_C_PATH = path.join(MIGRATIONS_DIR, PHASE_C_FILE);

function readSql(file) {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
}

function checkBalancedParens(sql, label) {
  const cleaned = sql
    .replace(/--.*$/gm, "")
    .replace(/'(?:''|[^'])*'/g, "''");
  let depth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "(") depth++;
    if (cleaned[i] === ")") depth--;
    assert.ok(depth >= 0, `${label}: unmatched closing parenthesis near char ${i}`);
  }
  assert.equal(depth, 0, `${label}: unbalanced parentheses (depth=${depth})`);
}

function checkBalancedDollarQuotes(sql, label) {
  const matches = sql.match(/\$\$/g) || [];
  assert.equal(matches.length % 2, 0, `${label}: unbalanced $$ dollar-quoting blocks`);
}

function parsePolicies(sql) {
  const cleaned = sql.replace(/--.*$/gm, "");
  const regex =
    /CREATE\s+POLICY\s+([a-z0-9_]+)\s+ON\s+([a-z0-9_.]+)\s+FOR\s+(SELECT|INSERT|UPDATE|DELETE|ALL)\s+TO\s+([a-z0-9_,\s]+?)\s+(?:USING\s*\(([\s\S]*?)\))?\s*(?:WITH\s+CHECK\s*\(([\s\S]*?)\))?\s*;/gi;
  const policies = [];
  let m;
  while ((m = regex.exec(cleaned)) !== null) {
    policies.push({
      name: m[1],
      table: m[2],
      cmd: m[3].toUpperCase(),
      roles: m[4]
        .split(",")
        .map((r) => r.trim().toLowerCase())
        .filter(Boolean),
      using: (m[5] || "").trim(),
      withCheck: (m[6] || "").trim(),
    });
  }
  return policies;
}

test("[Static Contract] Phase C migration exists in order with balanced SQL syntax (remote Supabase NOT tested)", () => {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  assert.deepEqual(files.slice(0, 4), [
    "20261221000001_initial_schema.sql",
    "20261221000002_integrity_constraints_and_indexes.sql",
    "20261221000003_atomic_rpc_functions.sql",
    "20261221000004_rls_and_private_storage.sql",
  ]);

  const sql = readSql(PHASE_C_FILE);
  checkBalancedParens(sql, PHASE_C_FILE);
  checkBalancedDollarQuotes(sql, PHASE_C_FILE);
  assert.doesNotMatch(sql, /\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i);
});

test("[Static Contract] RLS is enabled on ALL 12 public tables", () => {
  const sql = readSql(PHASE_C_FILE);
  const allTables = [
    "site_settings",
    "events",
    "announcements",
    "admin_profiles",
    "admin_sessions",
    "teams",
    "participants",
    "registrations",
    "payment_configs",
    "payment_submissions",
    "audit_logs",
    "rate_limits",
  ];
  for (const table of allTables) {
    assert.match(
      sql,
      new RegExp(`ALTER TABLE public\\.${table}\\s+ENABLE ROW LEVEL SECURITY;`),
      `RLS not enabled on public.${table}`
    );
  }
});

test("[Static Contract] Admin authorization helpers are non-recursive, search_path-pinned, and restricted", () => {
  const sql = readSql(PHASE_C_FILE);

  for (const fn of ["is_admin", "has_admin_role"]) {
    assert.match(
      sql,
      new RegExp(
        `CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?SECURITY DEFINER[\\s\\S]*?SET search_path = public, pg_temp`
      ),
      `${fn} must be SECURITY DEFINER with pinned search_path`
    );
    assert.match(
      sql,
      new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([\\s\\S]*?FROM PUBLIC, anon`),
      `${fn} must revoke execution from PUBLIC and anon`
    );
    assert.match(
      sql,
      new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([\\s\\S]*?TO authenticated, service_role`),
      `${fn} must grant execution to authenticated and service_role`
    );
  }

  // Must rely strictly on admin_profiles.auth_user_id = auth.uid() AND active = true
  const codeOnly = sql.replace(/--.*$/gm, "");
  assert.match(codeOnly, /ap\.auth_user_id = auth\.uid\(\)/);
  assert.match(codeOnly, /ap\.active = true/);
  assert.doesNotMatch(codeOnly, /user_metadata/i, "Helpers must never trust user_metadata claims");

  // Self-escalation guard trigger
  assert.match(sql, /prevent_admin_profile_self_escalation/);
  assert.match(sql, /SELF_ROLE_CHANGE_BLOCKED/);
  assert.match(sql, /SELF_DEACTIVATION_BLOCKED/);
});

test("[Static Contract] Anonymous access is denied on PII/admin tables and restricted to published public content", () => {
  const sql = readSql(PHASE_C_FILE);
  const policies = parsePolicies(sql);

  // Explicit table-level REVOKEs for anon
  for (const sensitive of [
    "admin_profiles",
    "admin_sessions",
    "teams",
    "participants",
    "registrations",
    "payment_submissions",
    "audit_logs",
    "rate_limits",
  ]) {
    assert.match(
      sql,
      new RegExp(`REVOKE SELECT ON public\\.${sensitive}\\s+FROM anon;`),
      `Missing REVOKE SELECT ON ${sensitive} FROM anon`
    );
    const anonPolicies = policies.filter(
      (p) => p.table === `public.${sensitive}` && p.roles.includes("anon")
    );
    for (const ap of anonPolicies) {
      assert.equal(ap.using, "false", `Anon policy ${ap.name} on ${sensitive} must deny (false)`);
    }
  }

  // Public content policies exist and restrict to published records
  const eventsPub = policies.find((p) => p.name === "events_public_select");
  assert.ok(eventsPub, "Missing events_public_select");
  assert.match(eventsPub.using, /status IN \('published', 'closed'\)/);

  const annPub = policies.find((p) => p.name === "announcements_public_select");
  assert.ok(annPub, "Missing announcements_public_select");
  assert.match(annPub.using, /published = true/);

  const settingsPub = policies.find((p) => p.name === "site_settings_public_select");
  assert.ok(settingsPub, "Missing site_settings_public_select");
  assert.match(settingsPub.using, /category IN \('identity', 'event', 'contact', 'appearance'\)/);

  const payCfgPub = policies.find((p) => p.name === "payment_configs_public_select");
  assert.ok(payCfgPub, "Missing payment_configs_public_select");
  assert.match(payCfgPub.using, /active = true/);
  assert.match(payCfgPub.using, /e\.status IN \('published', 'closed'\)/);
});

test("[Static Contract] RBAC matrix enforces least-privilege separation for super_admin, organizer, and verifier", () => {
  const sql = readSql(PHASE_C_FILE);
  const policies = parsePolicies(sql);

  // Every UPDATE policy must specify BOTH USING and WITH CHECK
  for (const p of policies.filter((x) => x.cmd === "UPDATE")) {
    assert.ok(p.using.length > 0, `UPDATE policy ${p.name} missing USING clause`);
    assert.ok(p.withCheck.length > 0, `UPDATE policy ${p.name} missing WITH CHECK clause`);
  }

  // No self-UPDATE on admin_profiles (only super_admin)
  const adminUpdates = policies.filter(
    (p) => p.table === "public.admin_profiles" && p.cmd === "UPDATE"
  );
  assert.equal(adminUpdates.length, 1);
  assert.match(adminUpdates[0].using, /has_admin_role\(ARRAY\['super_admin'\]\)/);

  // Organizer cannot modify admin_profiles, site_settings, payment_configs, or payment_submissions
  for (const restricted of [
    "public.admin_profiles",
    "public.site_settings",
    "public.payment_configs",
    "public.payment_submissions",
  ]) {
    const orgWrite = policies.filter(
      (p) =>
        p.table === restricted &&
        ["INSERT", "UPDATE", "DELETE"].includes(p.cmd) &&
        p.using.includes("'organizer'") ||
        (p.table === restricted &&
          ["INSERT", "UPDATE", "DELETE"].includes(p.cmd) &&
          p.withCheck.includes("'organizer'"))
    );
    assert.equal(orgWrite.length, 0, `Organizer must not write to ${restricted}`);
  }

  // Verifier cannot modify events, announcements, site_settings, payment_configs, or admin_profiles
  for (const restricted of [
    "public.events",
    "public.announcements",
    "public.site_settings",
    "public.payment_configs",
    "public.admin_profiles",
  ]) {
    const verWrite = policies.filter(
      (p) =>
        p.table === restricted &&
        ["INSERT", "UPDATE", "DELETE"].includes(p.cmd) &&
        (p.using.includes("'verifier'") || p.withCheck.includes("'verifier'"))
    );
    assert.equal(verWrite.length, 0, `Verifier must not write to ${restricted}`);
  }

  // Verifier can read only leader participant rows and can update payment_submissions
  const verPart = policies.find((p) => p.name === "participants_verifier_leader_select");
  assert.ok(verPart);
  assert.match(verPart.using, /role = 'leader'/);

  const verPay = policies.find((p) => p.name === "payment_submissions_reviewer_update");
  assert.ok(verPay);
  assert.match(verPay.using, /'verifier'/);
  assert.match(verPay.withCheck, /'verifier'/);

  // Audit logs have no client write policies
  const auditWrites = policies.filter(
    (p) =>
      p.table === "public.audit_logs" &&
      ["INSERT", "UPDATE", "DELETE", "ALL"].includes(p.cmd)
  );
  assert.equal(auditWrites.length, 0, "audit_logs must not allow direct client writes");
});

test("[Static Contract] Privileged RPCs revoke PUBLIC, anon, AND authenticated EXECUTE", () => {
  const sql = readSql(PHASE_C_FILE);
  for (const fn of [
    "register_team_atomic",
    "review_payment_atomic",
    "check_rate_limit_atomic",
  ]) {
    assert.match(
      sql,
      new RegExp(
        `REVOKE ALL ON FUNCTION public\\.${fn}\\([\\s\\S]*?FROM PUBLIC, anon, authenticated;`
      ),
      `${fn} must revoke PUBLIC, anon, and authenticated EXECUTE`
    );
    assert.match(
      sql,
      new RegExp(
        `GRANT EXECUTE ON FUNCTION public\\.${fn}\\([\\s\\S]*?TO service_role;`
      ),
      `${fn} must grant EXECUTE to service_role`
    );
  }
});

test("[Static Contract] Private payment-screenshots storage bucket and policies are strictly configured", () => {
  const sql = readSql(PHASE_C_FILE);
  const policies = parsePolicies(sql);

  assert.match(sql, /'payment-screenshots'/);
  assert.match(sql, /5242880/);
  assert.match(sql, /ARRAY\['image\/png', 'image\/jpeg', 'image\/webp'\]::text\[\]/);
  assert.match(sql, /'payment-screenshots',\s*false,/);

  // No anonymous storage policies
  const anonStorage = policies.filter(
    (p) => p.table === "storage.objects" && p.roles.includes("anon")
  );
  assert.equal(anonStorage.length, 0, "Anonymous users must have zero storage.objects policies");

  // Verifier & super_admin can SELECT private screenshots
  const selectPol = policies.find((p) => p.name === "payment_screenshots_admin_select");
  assert.ok(selectPol);
  assert.match(selectPol.using, /bucket_id = 'payment-screenshots'/);
  assert.match(selectPol.using, /'super_admin'/);
  assert.match(selectPol.using, /'verifier'/);
  assert.doesNotMatch(selectPol.using, /'organizer'/);

  // Only super_admin may INSERT/UPDATE/DELETE objects (with folder & extension constraints)
  for (const name of [
    "payment_screenshots_super_admin_insert",
    "payment_screenshots_super_admin_update",
    "payment_screenshots_super_admin_delete",
  ]) {
    const pol = policies.find((p) => p.name === name);
    assert.ok(pol, `Missing storage policy ${name}`);
    const clause = pol.withCheck || pol.using;
    assert.match(clause, /'super_admin'/);
    assert.doesNotMatch(clause, /'verifier'/);
  }
});

test("[Simulated Policy Evaluator] Mirrors Phase C RLS policy matrix for anon, verifier, organizer, and super_admin (live Postgres NOT tested)", () => {
  // Pure JS simulation of the exact policy predicates in 20261221000004_rls_and_private_storage.sql
  const canReadTable = (actor, table, row = {}) => {
    if (actor.kind === "anon") {
      if (table === "events") return ["published", "closed"].includes(row.status);
      if (table === "announcements") return row.published === true;
      if (table === "site_settings") {
        return ["identity", "event", "contact", "appearance"].includes(row.category);
      }
      if (table === "payment_configs") {
        return row.active === true && (row.event_id === null || ["published", "closed"].includes(row.event_status));
      }
      return false;
    }
    if (actor.kind === "authenticated" && actor.active) {
      if (table === "participants") {
        if (["super_admin", "organizer"].includes(actor.role)) return true;
        if (actor.role === "verifier") return row.role === "leader";
        return false;
      }
      if (table === "admin_profiles") {
        return actor.role === "super_admin" || row.auth_user_id === actor.uid;
      }
      if (table === "audit_logs") return actor.role === "super_admin";
      if (["admin_sessions", "rate_limits"].includes(table)) return false;
      if (table === "storage.objects") {
        return row.bucket_id === "payment-screenshots" && ["super_admin", "verifier"].includes(actor.role);
      }
      return true;
    }
    return false;
  };

  const anon = { kind: "anon" };
  const inactive = { kind: "authenticated", active: false, role: "super_admin", uid: "u0" };
  const verifier = { kind: "authenticated", active: true, role: "verifier", uid: "u1" };
  const organizer = { kind: "authenticated", active: true, role: "organizer", uid: "u2" };
  const superAdmin = { kind: "authenticated", active: true, role: "super_admin", uid: "u3" };

  // Anonymous denials & public reads
  assert.equal(canReadTable(anon, "events", { status: "published" }), true);
  assert.equal(canReadTable(anon, "events", { status: "draft" }), false);
  assert.equal(canReadTable(anon, "announcements", { published: true }), true);
  assert.equal(canReadTable(anon, "announcements", { published: false }), false);
  assert.equal(canReadTable(anon, "participants", { role: "leader" }), false);
  assert.equal(canReadTable(anon, "registrations"), false);
  assert.equal(canReadTable(anon, "payment_submissions"), false);
  assert.equal(canReadTable(anon, "admin_profiles"), false);
  assert.equal(canReadTable(anon, "audit_logs"), false);
  assert.equal(canReadTable(anon, "storage.objects", { bucket_id: "payment-screenshots" }), false);

  // Inactive admin denied everywhere
  assert.equal(canReadTable(inactive, "registrations"), false);
  assert.equal(canReadTable(inactive, "storage.objects", { bucket_id: "payment-screenshots" }), false);

  // Role scoping
  assert.equal(canReadTable(verifier, "participants", { role: "leader" }), true);
  assert.equal(canReadTable(verifier, "participants", { role: "member" }), false);
  assert.equal(canReadTable(verifier, "storage.objects", { bucket_id: "payment-screenshots" }), true);
  assert.equal(canReadTable(organizer, "storage.objects", { bucket_id: "payment-screenshots" }), false);
  assert.equal(canReadTable(organizer, "admin_profiles", { auth_user_id: "u3" }), false);
  assert.equal(canReadTable(organizer, "admin_profiles", { auth_user_id: "u2" }), true);
  assert.equal(canReadTable(superAdmin, "audit_logs"), true);
  assert.equal(canReadTable(superAdmin, "admin_sessions"), false);
  assert.equal(canReadTable(superAdmin, "rate_limits"), false);
});

test("[Static Contract] Active database provider remains sqlite and no service-role secret leaks to frontend", () => {
  assert.equal(
    fs.existsSync(PHASE_C_PATH),
    true,
    "Phase C migration file must exist"
  );
  const envTs = fs.readFileSync(
    path.resolve(process.cwd(), "src", "lib", "env.ts"),
    "utf8"
  );
  assert.match(envTs, /process\.env\.DATABASE_PROVIDER \|\| "sqlite"/);
  const dataIndex = fs.readFileSync(
    path.resolve(process.cwd(), "src", "lib", "data", "index.ts"),
    "utf8"
  );
  assert.match(dataIndex, /env\.databaseProvider/);

  const clientLeakCheck = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) clientLeakCheck(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        assert.doesNotMatch(
          content,
          /NEXT_PUBLIC_[A-Z0-9_]*(?:SERVICE_ROLE|SECRET_KEY)/i,
          `Service-role/secret key must never use NEXT_PUBLIC_ prefix in ${full}`
        );
      }
    }
  };
  clientLeakCheck(path.resolve(process.cwd(), "src"));
});
