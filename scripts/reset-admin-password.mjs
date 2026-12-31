/**
 * Interactive local Super Admin password reset utility.
 *
 * SECURITY:
 *   - Must be run interactively in YOUR own terminal.
 *   - Reads the new password hidden (no echo, no CLI arguments, never logged).
 *   - Verifies the account exists and is active in public.admin_profiles.
 *   - Never prints API keys, project URLs, or passwords.
 *   - Never changes roles or creates new accounts.
 *
 * Usage:
 *   node scripts/reset-admin-password.mjs --email=admin@example.com
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function promptHidden(label) {
  return new Promise((resolve) => {
    process.stdout.write(label);
    const stdin = process.stdin;
    const isTty = Boolean(stdin.isTTY);
    let value = "";

    const cleanup = () => {
      stdin.removeListener("data", onData);
      if (isTty) stdin.setRawMode(false);
      stdin.pause();
    };

    const onData = (buf) => {
      const str = buf.toString("utf8");
      for (const ch of str) {
        if (ch === "\r" || ch === "\n") {
          process.stdout.write("\n");
          cleanup();
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          // Ctrl+C
          process.stdout.write("\n");
          cleanup();
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (ch >= " ") {
          value += ch;
          process.stdout.write("*");
        }
      }
    };

    if (isTty) stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

loadEnvLocal();

const emailArg = process.argv.find((a) => a.startsWith("--email="));
const email = (emailArg ? emailArg.slice("--email=".length) : "").trim().toLowerCase();

if (!email || !email.includes("@")) {
  console.error("Usage: node scripts/reset-admin-password.mjs --email=<admin-email>");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing Supabase credentials in .env.local.");
  process.exit(1);
}

const sb = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: profile, error: pErr } = await sb
  .from("admin_profiles")
  .select("id, email, role, active, auth_user_id")
  .ilike("email", email)
  .maybeSingle();

if (pErr || !profile || !profile.active || !profile.auth_user_id) {
  console.error("No active linked admin_profiles account found for that email.");
  process.exit(1);
}

console.log(`Found active ${profile.role} account: ${profile.email}`);

const pw1 = await promptHidden("Enter new password (min 10 chars, input hidden): ");
if (pw1.length < 10) {
  console.error("Password must be at least 10 characters.");
  process.exit(1);
}
const pw2 = await promptHidden("Confirm new password (input hidden): ");
if (pw1 !== pw2) {
  console.error("Passwords do not match. No changes made.");
  process.exit(1);
}

const { error: uErr } = await sb.auth.admin.updateUserById(profile.auth_user_id, {
  password: pw1,
});

if (uErr) {
  console.error("Password update failed:", uErr.message);
  process.exit(1);
}

console.log("Password updated successfully. You can now sign in at http://localhost:3001/admin/login");
