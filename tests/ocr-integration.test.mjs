import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createWorker } from "tesseract.js";
import { generateAllSampleReceipts } from "../scripts/generate-sample-receipts.mjs";

// Note: tests parser regex logic inline (keeps pure ESM tests runnable directly via node --test)
function extractRef(text) {
  const m = text.match(/(?:UTR|REF|TXN)[\s:#\-]*([0-9]{10,16})/i) || text.match(/\b(\d{12})\b/);
  return m ? m[1] : "";
}
function extractAmount(text) {
  const m = text.match(/(?:INR|IMR|IHR|RS\.?|₹)\s*([\dS,]+(?:\.\d{1,2})?)/i);
  if (!m) return null;
  const normalized = m[1].replace(/,/g, "").replace(/^S/i, "5");
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

test("Sample watermarked receipts generate valid PNG files", () => {
  const outDir = path.resolve(process.cwd(), "storage", "sample-receipts");
  const generated = generateAllSampleReceipts(outDir);
  assert.equal(generated.length, 3);
  for (const g of generated) {
    assert.equal(fs.existsSync(g.path), true);
    const bytes = fs.readFileSync(g.path);
    assert.equal(bytes[0], 0x89);
    assert.equal(bytes[1], 0x50);
  }
});

test("Real Tesseract OCR extracts UTR, amount, and status from sample receipt (when traineddata available)", async (t) => {
  const cachePath = path.resolve(process.cwd(), "storage", "tessdata");
  const localFile = path.join(cachePath, "eng.traineddata");
  const localGz = path.join(cachePath, "eng.traineddata.gz");

  if (!fs.existsSync(localFile) && !fs.existsSync(localGz)) {
    t.skip("eng.traineddata not cached locally yet (run OCR once with network to cache in storage/tessdata/)");
    return;
  }

  const outDir = path.resolve(process.cwd(), "storage", "sample-receipts");
  const generated = generateAllSampleReceipts(outDir);
  const validReceipt = generated[0];

  const worker = await createWorker("eng", 1, {
    cachePath,
    langPath: cachePath,
    gzip: !fs.existsSync(localFile),
  });
  try {
    const { data } = await worker.recognize(validReceipt.path);
    const raw = data.text || "";
    assert.ok(raw.length > 20, "OCR output should contain receipt text");
    assert.equal(extractRef(raw), validReceipt.expectedRef);
    assert.equal(extractAmount(raw), validReceipt.expectedAmount);
    assert.match(raw, /SUCCESSFUL/i);
  } finally {
    await worker.terminate();
  }
});
