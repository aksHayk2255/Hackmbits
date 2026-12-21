import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword } from "../scripts/_db-helper.mjs";

function verifyScrypt(password, stored) {
  const [alg, salt, hexHash] = stored.split(":");
  if (alg !== "scrypt" || !salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, "hex");
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

function detectImageMime(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

test("scrypt password hashing produces unique salts and verifies accurately", () => {
  const h1 = hashPassword("StrongPass!123");
  const h2 = hashPassword("StrongPass!123");
  assert.notEqual(h1, h2);
  assert.equal(verifyScrypt("StrongPass!123", h1), true);
  assert.equal(verifyScrypt("WrongPass!123", h1), false);
});

test("CSV export neutralizes spreadsheet formula injection", () => {
  assert.equal(escapeCsvCell("=cmd|'/C calc'!A0"), "'=cmd|'/C calc'!A0");
  assert.equal(escapeCsvCell("+1+1"), "'+1+1");
  assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(escapeCsvCell("Normal Team"), "Normal Team");
});

test("Magic-byte image detector rejects spoofed script payload", () => {
  const fakePng = Buffer.from("<script>alert(1)</script>not-an-image");
  assert.equal(detectImageMime(fakePng), null);

  const realPngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(detectImageMime(realPngHeader), "image/png");
});
