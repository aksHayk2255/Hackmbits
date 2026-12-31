import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();

test("[HACKMBITS 2027] Official verified content contains zero invented splits, UPI, or bank details", () => {
  const content = fs.readFileSync(
    path.join(REPO_ROOT, "src/lib/hackmbits-content.ts"),
    "utf8"
  );

  assert.match(content, /eventName:\s*"HACKMBITS"/);
  assert.match(content, /tagline:\s*"Where the night compiles\."/);
  assert.match(content, /secondaryTagline:\s*"Build\. Innovate\. Disrupt\."/);
  assert.match(content, /dateLabel:\s*"15–16 January 2027"/);
  assert.match(content, /durationLabel:\s*"13-hour overnight hackathon"/);
  assert.match(content, /prizePoolLabel:\s*"₹15,000"/);
  assert.match(content, /feePerTeam:\s*800/);
  assert.match(content, /teamSizeMin:\s*1/);
  assert.match(content, /teamSizeMax:\s*4/);
  assert.match(content, /MBITS, NELLI MATTOM P\.O\., KOTHAMANGALAM, ERNAKULAM/);
  assert.match(content, /https:\/\/mbits\.ac\.in\/planning-and-monitoring\/iedc\//);

  // Must NEVER invent prize splits or fake payment accounts
  assert.doesNotMatch(content, /1st\s*prize|first\s*prize|runner.?up|₹10,000|₹5,000|₹3,000/i);
  assert.doesNotMatch(content, /@ok[a-z]+|@ybl|@upi|@paytm/i);
  assert.doesNotMatch(content, /IFSC|SBIN0|HDFC0|ICIC0/i);
});

test("[HACKMBITS 2027] Fee calculator enforces flat ₹800 per team", () => {
  const content = fs.readFileSync(
    path.join(REPO_ROOT, "src/lib/hackmbits-content.ts"),
    "utf8"
  );
  assert.match(content, /export function calculateFeePerTeam\(/);
  assert.match(content, /feePerTeam = HACKMBITS_DEFAULTS\.feePerTeam/);
  assert.doesNotMatch(content, /safeCount \* safeRate/);

  const teamApi = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/participant/team/route.ts"),
    "utf8"
  );
  // Server-side calculation — must never trust frontend amount
  assert.match(teamApi, /resolveConfiguredFeePerTeam\(settings\)/);
  assert.match(teamApi, /calculateFeePerTeam\(members\.length,\s*feePerTeam\)/);
  assert.match(teamApi, /registerTeamAtomic/);
  assert.match(teamApi, /members\.length < 1 \|\| members\.length > 4/);
  assert.doesNotMatch(teamApi, /parsed\.data\.amount_due|body\.amount_due/);
});

test("[HACKMBITS 2027] Migration 0007 enforces strict RLS deny-all on participant auth tables", () => {
  const migPath = path.join(
    REPO_ROOT,
    "supabase/migrations/20261230000007_hackmbits_participant_accounts.sql"
  );
  assert.equal(fs.existsSync(migPath), true);
  const sql = fs.readFileSync(migPath, "utf8").replace(/--.*$/gm, "");

  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.participant_accounts/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.participant_sessions/);
  assert.match(sql, /ALTER TABLE public\.participant_accounts ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /ALTER TABLE public\.participant_sessions ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON public\.participant_accounts FROM anon, authenticated/);
  assert.match(sql, /REVOKE ALL ON public\.participant_sessions FROM anon, authenticated/);
  assert.match(sql, /USING \(false\)[\s\S]*?WITH CHECK \(false\)/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS fee_per_participant numeric\(12, 2\) NOT NULL DEFAULT 200/);
});

test("[HACKMBITS 2027] Participant auth is completely isolated from Admin Auth cookies", () => {
  const partAuth = fs.readFileSync(
    path.join(REPO_ROOT, "src/lib/participant-auth.ts"),
    "utf8"
  );
  assert.match(partAuth, /hackmbits_participant_session/);
  assert.match(partAuth, /httpOnly:\s*true/);
  assert.match(partAuth, /sameSite:\s*"lax"/);
  assert.doesNotMatch(partAuth, /admin_profiles|super_admin|getSupabaseAdminClient.*auth\.signIn/i);
});

test("[HACKMBITS 2027] Neon Midnight design system, public sections, and routes exist", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "src/app/globals.css"), "utf8");
  assert.match(css, /#020617/i);
  assert.match(css, /#04122e/i);
  assert.match(css, /#0057ff/i);
  assert.match(css, /#00e5ff/i);
  assert.match(css, /nm-grid-bg/);
  assert.match(css, /nm-glass/);
  assert.match(css, /nm-glow-btn/);

  const requiredFiles = [
    "src/app/page.tsx",
    "src/app/signup/page.tsx",
    "src/app/login/page.tsx",
    "src/app/dashboard/page.tsx",
    "src/app/icon.svg",
    "src/components/HackMbitsLogo.tsx",
    "src/components/NeonNavbar.tsx",
    "src/components/NeonFooter.tsx",
    "src/components/CountdownTimer.tsx",
    "src/components/ParticipantDashboardClient.tsx",
    "src/app/api/participant/auth/register/route.ts",
    "src/app/api/participant/auth/login/route.ts",
    "src/app/api/participant/auth/logout/route.ts",
    "src/app/api/participant/me/route.ts",
    "src/app/api/participant/team/route.ts",
    "src/app/api/participant/profile/route.ts",
    "scripts/configure-hackmbits-2027.mjs",
  ];
  for (const rel of requiredFiles) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, rel)), true, `Missing ${rel}`);
  }

  const home = fs.readFileSync(path.join(REPO_ROOT, "src/app/page.tsx"), "utf8");
  assert.match(home, /WHERE THE NIGHT/i);
  assert.match(home, /COMPILES\./i);
  assert.match(home, /THE CHALLENGES[\s\S]*?ARE COMING\./i);
  assert.match(home, /prizePoolDisplay/);
  assert.match(home, /aboutParagraphs/);
  const content = fs.readFileSync(path.join(REPO_ROOT, "src/lib/hackmbits-content.ts"), "utf8");
  assert.match(content, /No sleep mode\. Only build mode\./);

  const adminShell = fs.readFileSync(
    path.join(REPO_ROOT, "src/components/AdminShell.tsx"),
    "utf8"
  );
  assert.match(adminShell, /\/admin\/events/);
  assert.match(adminShell, /\/admin\/announcements/);
  assert.match(adminShell, /\/admin\/settings/);
  assert.match(adminShell, /\/admin\/payments/);
  assert.match(adminShell, /\/admin\/registrations/);
});
