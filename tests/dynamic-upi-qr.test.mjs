import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";

const REPO_ROOT = process.cwd();

/**
 * Mirrors src/lib/qr.ts buildUpiUri & src/lib/hackmbits-content.ts calculateFeePerTeam
 * for direct Node test execution without TypeScript compilation.
 */
function calculateFeePerTeam(_memberCount, feePerTeam = 800) {
  return Math.max(0, Number.isFinite(feePerTeam) ? feePerTeam : 800);
}

function buildUpiUri({ upiId, payeeName, amount, note }) {
  const params = new URLSearchParams();
  params.set("pa", upiId.trim());
  params.set("pn", payeeName.trim());
  if (amount > 0) params.set("am", amount.toFixed(2));
  params.set("cu", "INR");
  if (note) params.set("tn", note.slice(0, 60));
  return `upi://pay?${params.toString()}`;
}

test("[Dynamic UPI QR] Generates exact ₹800.00 amount-locked UPI URI & valid QR for all 4 team sizes (1–4)", async () => {
  const expected = [
    { members: 1, amount: 800, formatted: "800.00" },
    { members: 2, amount: 800, formatted: "800.00" },
    { members: 3, amount: 800, formatted: "800.00" },
    { members: 4, amount: 800, formatted: "800.00" },
  ];

  const qrOutputs = new Set();

  for (const row of expected) {
    const calculated = calculateFeePerTeam(row.members, 800);
    assert.equal(calculated, row.amount, `Expected flat ₹${row.amount} for ${row.members} member(s)`);

    const uri = buildUpiUri({
      upiId: "demo.hackmbits@okaxis",
      payeeName: "IEDC MBITS",
      amount: calculated,
      note: "HMB-TEST01",
    });

    assert.ok(uri.startsWith("upi://pay?"));
    const parsed = new URL(uri);
    assert.equal(parsed.searchParams.get("pa"), "demo.hackmbits@okaxis");
    assert.equal(parsed.searchParams.get("pn"), "IEDC MBITS");
    assert.equal(parsed.searchParams.get("am"), row.formatted);
    assert.equal(parsed.searchParams.get("cu"), "INR");

    const qrDataUrl = await QRCode.toDataURL(uri, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
    });
    assert.ok(qrDataUrl.startsWith("data:image/png;base64,"));
    qrOutputs.add(qrDataUrl);
  }

  // Every team size produces the identical flat ₹800.00 QR code image
  assert.equal(qrOutputs.size, 1);
});

test("[Dynamic UPI QR] Both payment endpoints prefer dynamic amount-locked QR and compute flat ₹800 server-side", () => {
  const meRoute = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/participant/me/route.ts"),
    "utf8"
  );
  assert.match(meRoute, /calculateFeePerTeam\(memberList\.length,\s*feePerTeam\)/);
  assert.match(meRoute, /buildUpiUri\(/);
  assert.match(meRoute, /amount:\s*authoritativeAmountDue/);
  assert.match(meRoute, /const qrDataUrl = generatedQr \|\| uploadedQr;/);

  const payInfoRoute = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/public/registrations/[code]/payment-info/route.ts"),
    "utf8"
  );
  assert.match(payInfoRoute, /calculateFeePerTeam\(memberCount,\s*feePerTeam\)/);
  assert.match(payInfoRoute, /buildUpiUri\(/);
  assert.match(payInfoRoute, /amount:\s*authoritativeAmount/);
  assert.match(payInfoRoute, /const qrDataUrl = generatedQr \|\| uploadedQr;/);

  const submitRoute = fs.readFileSync(
    path.join(REPO_ROOT, "src/app/api/public/payments/submit/route.ts"),
    "utf8"
  );
  assert.match(submitRoute, /repo\.participants\.listByTeam\(reg\.team_id\)/);
  assert.match(submitRoute, /calculateFeePerTeam\(registeredMembers\.length \|\| 1,\s*feePerTeam\)/);

  const qrLib = fs.readFileSync(path.join(REPO_ROOT, "src/lib/qr.ts"), "utf8");
  assert.match(qrLib, /url\.set\("pa"/);
  assert.match(qrLib, /url\.set\("pn"/);
  assert.match(qrLib, /url\.set\("am",\s*params\.amount\.toFixed\(2\)\)/);
  assert.match(qrLib, /url\.set\("cu",\s*"INR"\)/);
});

test("[Dynamic UPI QR] No OCR and no auto-approval introduced", () => {
  for (const rel of [
    "src/app/api/participant/me/route.ts",
    "src/app/api/public/registrations/[code]/payment-info/route.ts",
    "src/app/api/public/payments/submit/route.ts",
    "src/lib/qr.ts",
  ]) {
    const src = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.doesNotMatch(src, /tesseract|runReceiptOcr|auto.?approv/i, `Unexpected OCR/auto-approve in ${rel}`);
  }
});
