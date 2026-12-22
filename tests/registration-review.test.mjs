import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();

test("[Registration Review] Migration 0006 adds separate review columns without altering payment workflow", () => {
  const migPath = path.join(
    REPO_ROOT,
    "supabase/migrations/20261222000006_registration_review_status.sql"
  );
  assert.equal(fs.existsSync(migPath), true);
  const sql = fs.readFileSync(migPath, "utf8").replace(/--.*$/gm, "");

  assert.match(sql, /ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'pending'/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS review_reason text NOT NULL DEFAULT ''/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS review_decided_by uuid REFERENCES public\.admin_profiles\(id\)/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS review_decided_at timestamptz/);
  assert.match(sql, /CHECK \(review_status IN \('pending', 'approved', 'declined'\)\)/);

  // Must NEVER alter payment_submissions, RPC functions, or registrations.status
  assert.doesNotMatch(sql, /payment_submissions/i);
  assert.doesNotMatch(sql, /review_payment_atomic/i);
  assert.doesNotMatch(sql, /ALTER COLUMN status/i);
});

test("[Registration Review] Decision API enforces RBAC, CSRF, duplicate prevention, audit log, and payment isolation", () => {
  const route = fs
    .readFileSync(
      path.join(REPO_ROOT, "src/app/api/admin/registrations/[id]/decision/route.ts"),
      "utf8"
    )
    .replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(route, /verifyCsrfOrigin/);
  assert.match(route, /requireAdminApi\(\["super_admin", "organizer"\]\)/);
  assert.match(route, /ALREADY_DECIDED/);
  assert.match(route, /status:\s*409/);
  assert.match(route, /logAudit/);
  assert.match(route, /payment_status_unchanged:\s*true/);
  assert.doesNotMatch(route, /payment_submissions|reviewPaymentAtomic/i);
});

test("[Registration Review] AdminRegistrationsClient renders Approve/Decline modal with decline confirmation", () => {
  const ui = fs.readFileSync(
    path.join(REPO_ROOT, "src/components/AdminRegistrationsClient.tsx"),
    "utf8"
  );
  assert.match(ui, /Approve/);
  assert.match(ui, /Decline/);
  assert.match(ui, /Confirm Registration Decline/);
  assert.match(ui, /Optional Decline Reason/);
  assert.match(ui, /Team Leader/);
  assert.match(ui, /Payment Status \(Separate\)/);
  assert.match(ui, /role="dialog"/);
  assert.match(ui, /Pending review/);
});

test("[Registration Review] Participant status uses authoritative review_status and never auto-confirms", () => {
  const statusApi = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/public/status/route.ts"),
    "utf8"
  );
  assert.match(statusApi, /review_status:\s*reg\.review_status \|\| "pending"/);
  assert.match(statusApi, /no-store/);

  const statusClient = fs.readFileSync(
    path.join(REPO_ROOT, "src/components/StatusLookupClient.tsx"),
    "utf8"
  );
  assert.match(statusClient, /PENDING — Awaiting Admin Approval/);
  assert.match(statusClient, /Congratulations! Your registration has been confirmed by the event administrator\./);
  assert.match(statusClient, /DECLINED/);
  assert.match(statusClient, /Awaiting Payment/);
  assert.match(statusClient, /Payment Submitted/);
  assert.match(statusClient, /Under Verification/);

  const regForm = fs.readFileSync(
    path.join(REPO_ROOT, "src/components/RegistrationForm.tsx"),
    "utf8"
  );
  assert.match(regForm, /Your registration has been submitted successfully and is awaiting administrator approval\./);
  assert.doesNotMatch(regForm, /Registration Confirmed!/);
});
