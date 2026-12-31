import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();

/**
 * Mirrors parsePaymentScreenshotText rules from src/lib/payment-screenshot-check.ts
 * while also verifying the real module source retains those exact safeguards.
 */
async function loadParser() {
  const { parsePaymentScreenshotText } = await import("../src/lib/payment-screenshot-check.ts");
  return parsePaymentScreenshotText;
}

test("[Screenshot Check] Real payment-screenshot-check.ts enforces valid ₹800 / Transaction ID extraction", async () => {
  const parse = await loadParser();

  // 1. Classic Google Pay screenshot with both ₹800 and 12-digit UPI Transaction ID
  const gpay = parse(
    "Paid to IEDC MBITS\n₹800.00\nCompleted\nUPI transaction ID\n436512345678\nGoogle Pay",
    800
  );
  assert.equal(gpay.isValid, true);
  assert.equal(gpay.amountMatched, true);
  assert.equal(gpay.transactionId, "436512345678");

  // 2. PhonePe UTR-only (amount unreadable)
  const phonepe = parse(
    "Transaction Successful\nPhonePe\nUTR: 411122223333\nDebited from Bank",
    800
  );
  assert.equal(phonepe.isValid, true);
  assert.equal(phonepe.amountMatched, false);
  assert.equal(phonepe.transactionId, "411122223333");

  // 3. Amount ₹800 only (no txn ID visible)
  const amtOnly = parse(
    "Payment successful\nPaid Rs. 800\nUPI Transfer",
    800
  );
  assert.equal(amtOnly.isValid, true);
  assert.equal(amtOnly.amountMatched, true);
  assert.equal(amtOnly.transactionId, "");

  // 4. Random non-payment photo / meme text MUST be rejected
  const randomImg = parse("Happy Birthday bro! See you tomorrow at college", 800);
  assert.equal(randomImg.isValid, false);
  assert.equal(randomImg.amountMatched, false);
  assert.equal(randomImg.transactionId, "");

  // 5. Wrong amount (₹1800 or ₹8000 must NOT falsely match ₹800)
  const wrongAmt = parse("Paid ₹1800 to some shop\nCompleted", 800);
  assert.equal(wrongAmt.isValid, false);
  assert.equal(wrongAmt.amountMatched, false);

  // 6. Blank / unreadable image MUST be rejected
  const blank = parse("", 800);
  assert.equal(blank.isValid, false);
});

test("[Screenshot Check] Client check never auto-approves on the server", () => {
  const src = fs.readFileSync(
    path.join(REPO_ROOT, "src/lib/payment-screenshot-check.ts"),
    "utf8"
  );
  assert.match(src, /await import\("tesseract\.js"\)/);
  assert.doesNotMatch(src, /reviewPaymentAtomic|supabase|verification_status:\s*"approved"/i);
});
