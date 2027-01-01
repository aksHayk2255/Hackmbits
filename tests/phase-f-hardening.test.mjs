import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();

test("[Phase F Contract] Security headers include CSP, HSTS, COOP, nosniff, DENY, Referrer-Policy, Permissions-Policy", () => {
  const nextCfg = fs.readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");
  assert.match(nextCfg, /Content-Security-Policy/);
  assert.match(nextCfg, /Strict-Transport-Security/);
  assert.match(nextCfg, /X-Content-Type-Options.*nosniff/);
  assert.match(nextCfg, /X-Frame-Options.*DENY/);
  assert.match(nextCfg, /Referrer-Policy.*strict-origin-when-cross-origin/);
  assert.match(nextCfg, /Permissions-Policy[\s\S]*?camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\)/);
  assert.match(nextCfg, /Cross-Origin-Opener-Policy.*same-origin/);
  assert.match(nextCfg, /poweredByHeader:\s*false/);
});

test("[Phase F Contract] Last active super_admin cannot be deactivated or demoted via API", () => {
  const usersRoute = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/admin/users/route.ts"),
    "utf8"
  );
  assert.match(usersRoute, /activeSuperAdminCount <= 1/);
  assert.match(usersRoute, /Cannot demote the last active super_admin account/);
  assert.match(usersRoute, /Cannot deactivate the last active super_admin account/);
  assert.match(usersRoute, /updateRole/);
});

test("[Phase F Contract] Cookie security defaults true over production HTTPS and email secrets stay server-only", () => {
  const envTs = fs.readFileSync(path.join(REPO_ROOT, "src/lib/env.ts"), "utf8");
  assert.match(envTs, /NODE_ENV === "production"/);
  assert.match(envTs, /startsWith\("https:\/\/"\)/);
  assert.match(envTs, /RESEND_API_KEY/);
  assert.match(envTs, /Attempted to read RESEND_API_KEY in browser code/);

  // Ensure no client component imports email service or RESEND_API_KEY
  const checkClient = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) checkClient(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const text = fs.readFileSync(full, "utf8");
        if (/^["']use client["']/m.test(text)) {
          assert.doesNotMatch(text, /RESEND_API_KEY/);
          assert.doesNotMatch(text, /@\/lib\/email/);
        }
      }
    }
  };
  checkClient(path.join(REPO_ROOT, "src"));
});

test("[Phase F Contract] Configurable email service includes all 9 HTML-escaped templates and non-blocking wrapper", () => {
  const templatesTs = fs.readFileSync(
    path.join(REPO_ROOT, "src/lib/email/templates.ts"),
    "utf8"
  );
  const expectedTemplates = [
    "registration_confirmation",
    "payment_submission_received",
    "payment_approved",
    "payment_rejected",
    "payment_resubmission_requested",
    "event_announcement",
    "schedule_change",
    "registration_reminder",
    "admin_invitation",
  ];
  for (const name of expectedTemplates) {
    assert.match(templatesTs, new RegExp(`"${name}"`));
  }
  assert.match(templatesTs, /function escapeHtml/);

  const indexTs = fs.readFileSync(path.join(REPO_ROOT, "src/lib/email/index.ts"), "utf8");
  assert.match(indexTs, /email_provider_disabled/);
  assert.match(indexTs, /duplicate_suppressed/);
  assert.match(indexTs, /sendNotificationSafely/);
});

test("[Phase F Contract] Production env template and deployment guide exist with placeholders only", () => {
  const envExample = fs.readFileSync(path.join(REPO_ROOT, ".env.example"), "utf8");
  assert.match(envExample, /DATABASE_PROVIDER=supabase/);
  assert.match(envExample, /NEXT_PUBLIC_SUPABASE_URL=/);
  assert.match(envExample, /SUPABASE_SERVICE_ROLE_KEY=/);
  assert.match(envExample, /EMAIL_PROVIDER=disabled/);
  assert.match(envExample, /TRUST_PROXY=/);
  assert.doesNotMatch(envExample, /sb_secret_[A-Za-z0-9_-]{20,}/);
  assert.doesNotMatch(envExample, /sb_publishable_[A-Za-z0-9_-]{20,}/);

  const deployDoc = path.join(REPO_ROOT, "docs/PRODUCTION_DEPLOYMENT.md");
  assert.equal(fs.existsSync(deployDoc), true);
  const docText = fs.readFileSync(deployDoc, "utf8");
  assert.match(docText, /Backup/i);
  assert.match(docText, /Rollback/i);
  assert.match(docText, /Incident Response/i);
});

test("[Phase F Contract] Participant status portal enforces accessibility labels, alert role, and print confirmation", () => {
  const statusClient = fs.readFileSync(
    path.join(REPO_ROOT, "src/components/StatusLookupClient.tsx"),
    "utf8"
  );
  assert.match(statusClient, /htmlFor="status-reg-code"/);
  assert.match(statusClient, /htmlFor="status-leader-email"/);
  assert.match(statusClient, /role="alert"/);
  assert.match(statusClient, /window\.print\(\)/);
});

test("[Phase F Contract] Admin overview & payment routes preserve sample warnings and atomic review", () => {
  const adminPage = fs.readFileSync(path.join(REPO_ROOT, "src/app/admin/page.tsx"), "utf8");
  const adminSsr = fs.readFileSync(path.join(REPO_ROOT, "src/lib/admin-ssr.ts"), "utf8");
  assert.match(adminPage, /fetchAdminOverviewForSsr/);
  assert.match(adminSsr, /getTemplateReadinessReport/);
  assert.match(adminPage, /unresolved placeholder token/i);

  const reviewRoute = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/admin/payments/[id]/review/route.ts"),
    "utf8"
  );
  assert.match(reviewRoute, /reviewPaymentAtomic/);
  assert.match(reviewRoute, /sendNotificationSafely/);
});
