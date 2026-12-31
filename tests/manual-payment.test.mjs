import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();

test("[Manual Payment] Server-side OCR route stays removed; client-side screenshot check preserves manual approval", () => {
  assert.equal(fs.existsSync(path.join(REPO_ROOT, "src/lib/ocr")), false);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, "src/app/api/admin/payments/[id]/ocr")), false);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, "src/lib/payment-screenshot-check.ts")), true);

  const nextCfg = fs.readFileSync(path.join(REPO_ROOT, "next.config.ts"), "utf8");
  assert.doesNotMatch(nextCfg, /tesseract\.js/);
  assert.match(nextCfg, /https:\/\/cdn\.jsdelivr\.net/);
  assert.match(nextCfg, /https:\/\/tessdata\.projectnaptha\.com/);

  // Server submit route & admin UI remain 100% free of server-side OCR / auto-approval
  const serverAndAdminFiles = [
    "src/app/api/public/payments/submit/route.ts",
    "src/components/AdminPaymentsClient.tsx",
    "src/components/StatusLookupClient.tsx",
    "src/components/AdminShell.tsx",
  ];
  for (const rel of serverAndAdminFiles) {
    const content = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.doesNotMatch(
      content,
      /tesseract|runReceiptOcr|evaluatePaymentMatch|Re-run OCR/i,
      `Found active OCR reference in ${rel}`
    );
    if (rel !== "src/app/api/public/payments/submit/route.ts") {
      assert.doesNotMatch(content, /ocr_match_score/i, `Found ocr_match_score in ${rel}`);
    } else {
      assert.match(content, /ocr_match_score:\s*0/);
    }
  }

  // Both participant upload UIs run client-side verification & auto-fill txn ID
  for (const rel of [
    "src/components/PaymentSubmitClient.tsx",
    "src/components/ParticipantDashboardClient.tsx",
  ]) {
    const content = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.match(content, /verifyPaymentScreenshotInBrowser/);
    assert.match(content, /scanState === "invalid"/);
    assert.match(content, /res\.transactionId/);
  }
});

test("[Manual Payment] Submit route enforces server-side fee, magic-byte upload, duplicate SHA-256 & pending guard", () => {
  const submitRoute = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/public/payments/submit/route.ts"),
    "utf8"
  );
  assert.match(submitRoute, /storePaymentScreenshot/);
  assert.match(submitRoute, /countDuplicateScreenshotHash/);
  assert.match(submitRoute, /latestSub\.verification_status === "pending"/);
  assert.match(submitRoute, /ocr_status:\s*"skipped"/);
  assert.match(submitRoute, /verification_status:\s*"pending"/);
  assert.match(submitRoute, /PAYMENT SUBMITTED SUCCESSFULLY/);
});

test("[Manual Payment] Admin review requires reason for Reject and Request Re-upload and keeps atomic audit", () => {
  const reviewRoute = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/admin/payments/[id]/review/route.ts"),
    "utf8"
  );
  assert.match(reviewRoute, /requireAdminApi\(\["super_admin", "verifier"\]\)/);
  assert.match(reviewRoute, /verification_status === "rejected" \|\|[\s\S]*?verification_status === "flagged"/);
  assert.match(reviewRoute, /reviewPaymentAtomic/);

  const adminUi = fs.readFileSync(
    path.join(REPO_ROOT, "src/components/AdminPaymentsClient.tsx"),
    "utf8"
  );
  assert.match(adminUi, /Approve Payment/);
  assert.match(adminUi, /Reject Payment/);
  assert.match(adminUi, /Request Re-upload/);
  assert.match(adminUi, /Team Members/);
  assert.match(adminUi, /leader_phone/);
  assert.match(adminUi, /\/api\/admin\/payments\/\$\{selected\.id\}\/screenshot/);
});

test("[Manual Payment] Participant UI displays all manual statuses and allows re-upload only on reject/request", () => {
  const dash = fs.readFileSync(
    path.join(REPO_ROOT, "src/components/ParticipantDashboardClient.tsx"),
    "utf8"
  );
  for (const label of [
    "Pending Payment",
    "Verification Pending",
    "Payment Approved",
    "Payment Rejected",
    "Re-upload Requested",
    "Registration Confirmed",
  ]) {
    assert.match(dash, new RegExp(label));
  }
  assert.match(dash, /PAYMENT SUBMITTED SUCCESSFULLY/);
  assert.match(dash, /Your payment is awaiting administrator verification\./);
  assert.match(dash, /latestPaymentStatus === "rejected" \|\|[\s\S]*?latestPaymentStatus === "flagged"/);
});
