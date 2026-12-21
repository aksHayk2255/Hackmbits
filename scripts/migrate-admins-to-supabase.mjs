/**
 * Safe Administrator Migration Script: SQLite admin_users -> Supabase Auth + admin_profiles
 *
 * Usage:
 *   Dry run (default, zero writes):
 *     node scripts/migrate-admins-to-supabase.mjs
 *
 *   Apply (creates/invites Supabase Auth users & links admin_profiles.auth_user_id):
 *     node scripts/migrate-admins-to-supabase.mjs --apply
 *
 * Safety Guarantees:
 *   - NEVER reads or migrates scrypt password hashes into Supabase Auth.
 *   - NEVER hardcodes or prints passwords/secrets.
 *   - Uses inviteUserByEmail() so administrators set a fresh password securely.
 *   - Preserves existing roles (`super_admin`, `organizer`, `verifier`).
 *   - Leaves the existing SQLite database completely untouched.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";

const applyMode = process.argv.includes("--apply");

// Minimal .env.local reader so CLI works without dotenv dependency
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

const dbPath = path.isAbsolute(process.env.DATABASE_PATH || "")
  ? process.env.DATABASE_PATH
  : path.resolve(process.cwd(), process.env.DATABASE_PATH || "./data/eventhub.db");

if (!fs.existsSync(dbPath)) {
  console.error(`[migrate-admins] SQLite database not found at ${dbPath}`);
  process.exit(1);
}

const db = new DatabaseSync(dbPath, { readOnly: true });
const activeAdmins = db
  .prepare(
    "SELECT id, email, full_name, role, active FROM admin_users WHERE active = 1 ORDER BY id ASC"
  )
  .all();
db.close();

console.log(`[migrate-admins] Found ${activeAdmins.length} active SQLite admin account(s).`);
console.log(`[migrate-admins] Mode: ${applyMode ? "APPLY (writes to Supabase)" : "DRY-RUN (no writes)"}`);

for (const admin of activeAdmins) {
  console.log(`  - ${admin.email} (role: ${admin.role})`);
}

if (!applyMode) {
  console.log("\n[migrate-admins] Dry run complete. Re-run with --apply when ready to invite/link in Supabase.");
  process.exit(0);
}

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const secretKey = (
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ""
).trim();

if (!supabaseUrl || !secretKey) {
  console.error("[migrate-admins] Missing NEXT_PUBLIC_SUPABASE_URL or server secret key.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: existingUsersPage, error: listErr } = await supabase.auth.admin.listUsers();
if (listErr) {
  console.error("[migrate-admins] Failed to list Supabase Auth users:", listErr.message);
  process.exit(1);
}
const authUsersByEmail = new Map(
  (existingUsersPage?.users || []).map((u) => [String(u.email || "").toLowerCase(), u])
);

const redirectTo = `${(process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/+$/, "")}/admin/login`;

for (const admin of activeAdmins) {
  const email = String(admin.email).toLowerCase();
  if (email.endsWith(".invalid")) {
    console.log(`  [skip] ${email} (development placeholder email)`);
    continue;
  }

  let authUser = authUsersByEmail.get(email);
  if (!authUser) {
    const { data: invited, error: inviteErr } =
      await supabase.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (inviteErr || !invited.user) {
      console.error(`  [error] Could not invite ${email}:`, inviteErr?.message);
      continue;
    }
    authUser = invited.user;
    console.log(`  [invited] ${email} -> auth_user_id linked`);
  } else {
    console.log(`  [exists] ${email} -> reusing existing Auth user`);
  }

  const { data: existingProfile } = await supabase
    .from("admin_profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  if (existingProfile) {
    const { error: updErr } = await supabase
      .from("admin_profiles")
      .update({
        auth_user_id: authUser.id,
        full_name: admin.full_name,
        role: admin.role,
        active: true,
        password_hash: null,
      })
      .eq("id", existingProfile.id);
    if (updErr) console.error(`  [error] Profile update failed for ${email}:`, updErr.message);
  } else {
    const { error: insErr } = await supabase.from("admin_profiles").insert({
      auth_user_id: authUser.id,
      email,
      full_name: admin.full_name,
      role: admin.role,
      password_hash: null,
      active: true,
    });
    if (insErr) console.error(`  [error] Profile insert failed for ${email}:`, insErr.message);
  }
}

console.log("\n[migrate-admins] Finished. SQLite database was left unmodified.");
