/**
 * Secure First Super Admin Linking Utility (Server-Only CLI)
 *
 * Links an EXISTING Supabase Authentication user to public.admin_profiles
 * with role = 'super_admin' and active = true.
 *
 * Usage:
 *   node scripts/link-super-admin.mjs --auth-user-id <uuid> [--full-name "Display Name"]
 *   node scripts/link-super-admin.mjs --auth-user-id <uuid> --verify-only
 *
 * Safety Guarantees:
 *   - NEVER creates, deletes, or modifies any Supabase Auth user.
 *   - NEVER sets or reads user_metadata to grant permissions.
 *   - NEVER sets or migrates scrypt password hashes (password_hash = null).
 *   - NEVER accepts untrusted/unverified emails or .invalid placeholders.
 *   - Prevents duplicate profiles by checking both auth_user_id and email.
 *   - Writes an immutable audit_logs entry for traceability.
 *   - NEVER prints secret keys, tokens, passwords, or full emails/URLs.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return "";
  return String(process.argv[idx + 1]).trim();
}

function maskEmail(email) {
  const [local, domain] = String(email || "").split("@");
  if (!local || !domain) return "INVALID";
  return `${local[0]}***@${domain}`;
}

async function main() {
  loadEnvLocal();

  const authUserId = (
    getArg("--auth-user-id") ||
    process.env.BOOTSTRAP_SUPER_ADMIN_AUTH_USER_ID ||
    ""
  ).trim();
  const fullName = (
    getArg("--full-name") ||
    process.env.BOOTSTRAP_SUPER_ADMIN_NAME ||
    "Super Admin"
  )
    .trim()
    .slice(0, 120);
  const verifyOnly = process.argv.includes("--verify-only");

  if (!UUID_REGEX.test(authUserId)) {
    console.error("[link-super-admin] Provide a valid UUID via --auth-user-id <uuid>.");
    process.exit(1);
  }

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();

  if (!supabaseUrl || !secretKey) {
    console.error("[link-super-admin] Missing Supabase URL or server secret key.");
    process.exit(1);
  }

  const admin = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Fetch and validate existing Supabase Auth user (read-only)
  const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(authUserId);
  if (userErr || !userRes?.user) {
    console.error("[link-super-admin] Existing Auth user not found:", userErr?.message || "unknown");
    process.exit(1);
  }

  const authUser = userRes.user;
  const email = String(authUser.email || "").trim().toLowerCase();
  if (!email || !email.includes("@") || email.endsWith(".invalid")) {
    console.error("[link-super-admin] Auth user email is missing or a .invalid placeholder.");
    process.exit(1);
  }
  if (!authUser.email_confirmed_at) {
    console.error("[link-super-admin] Auth user email is not confirmed. Confirm email first.");
    process.exit(1);
  }
  if (authUser.banned_until) {
    console.error("[link-super-admin] Auth user is banned/suspended.");
    process.exit(1);
  }

  console.log(`[link-super-admin] Verified existing Auth user: ${authUser.id} (${maskEmail(email)})`);

  // 2. Check existing admin_profiles for auth_user_id or email (prevent duplicates)
  const [{ data: byAuth, error: byAuthErr }, { data: byEmail, error: byEmailErr }] =
    await Promise.all([
      admin.from("admin_profiles").select("*").eq("auth_user_id", authUser.id).maybeSingle(),
      admin.from("admin_profiles").select("*").ilike("email", email).maybeSingle(),
    ]);

  if (byAuthErr || byEmailErr) {
    console.error(
      "[link-super-admin] Failed querying admin_profiles:",
      byAuthErr?.message || byEmailErr?.message
    );
    process.exit(1);
  }

  if (byAuth && byEmail && byAuth.id !== byEmail.id) {
    console.error("[link-super-admin] CONFLICT: auth_user_id and email point to different admin_profiles.");
    process.exit(1);
  }

  const existing = byAuth || byEmail;

  if (verifyOnly) {
    if (!existing) {
      console.error("[link-super-admin] VERIFY FAILED: No matching admin_profiles record.");
      process.exit(1);
    }
    console.log(
      "[link-super-admin] VERIFIED:",
      JSON.stringify({
        profile_id: existing.id,
        auth_user_id: existing.auth_user_id,
        email_masked: maskEmail(existing.email),
        role: existing.role,
        active: existing.active,
        password_hash_cleared: existing.password_hash === null,
      })
    );
    return;
  }

  // 3. Create or safely update profile (never touches auth.users or user_metadata)
  let profile;
  let createdNew = false;

  if (existing) {
    const { data: updated, error: updErr } = await admin
      .from("admin_profiles")
      .update({
        auth_user_id: authUser.id,
        email,
        full_name: existing.full_name || fullName,
        role: "super_admin",
        active: true,
        password_hash: null,
      })
      .eq("id", existing.id)
      .select("id, auth_user_id, email, full_name, role, active, password_hash, created_at, updated_at")
      .single();

    if (updErr || !updated) {
      console.error("[link-super-admin] Failed updating admin_profiles:", updErr?.message);
      process.exit(1);
    }
    profile = updated;
    console.log(`[link-super-admin] Updated existing admin_profiles row: ${profile.id}`);
  } else {
    const { data: inserted, error: insErr } = await admin
      .from("admin_profiles")
      .insert({
        auth_user_id: authUser.id,
        email,
        full_name: fullName,
        role: "super_admin",
        password_hash: null,
        active: true,
      })
      .select("id, auth_user_id, email, full_name, role, active, password_hash, created_at, updated_at")
      .single();

    if (insErr || !inserted) {
      console.error("[link-super-admin] Failed inserting admin_profiles:", insErr?.message);
      process.exit(1);
    }
    profile = inserted;
    createdNew = true;
    console.log(`[link-super-admin] Created super_admin profile: ${profile.id}`);
  }

  // 4. Record audit log entry
  const { error: audErr } = await admin.from("audit_logs").insert({
    admin_profile_id: profile.id,
    action: createdNew ? "admin.super_admin_bootstrapped" : "admin.super_admin_relinked",
    entity_type: "admin_profile",
    entity_id: profile.id,
    details: {
      auth_user_id: authUser.id,
      role: "super_admin",
      source: "scripts/link-super-admin.mjs",
    },
    ip_address: "cli-bootstrap",
  });
  if (audErr) {
    console.warn("[link-super-admin] Warning: could not write audit log:", audErr.message);
  }

  console.log(
    "[link-super-admin] SUCCESS:",
    JSON.stringify({
      profile_id: profile.id,
      auth_user_id: profile.auth_user_id,
      email_masked: maskEmail(profile.email),
      role: profile.role,
      active: profile.active,
      password_hash_cleared: profile.password_hash === null,
      created_new: createdNew,
    })
  );
}

main().catch((err) => {
  console.error("[link-super-admin] Fatal:", err?.message || err);
  process.exit(1);
});
