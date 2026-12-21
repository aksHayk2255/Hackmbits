import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

/**
 * Clean 5x7 ASCII bitmap font for crisp OCR-readable synthetic test payment screenshots.
 * All receipts are strictly watermarked as SAMPLE / TEST RECEIPTS with dummy values.
 */
const FONT_5X7 = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "00001", "11110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "00110", "00110"],
  ",": ["00000", "00000", "00000", "00000", "00100", "00100", "01000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "@": ["01110", "10001", "10111", "10101", "10110", "10000", "01110"],
  "_": ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  "#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
  "[": ["01110", "01000", "01000", "01000", "01000", "01000", "01110"],
  "]": ["01110", "00010", "00010", "00010", "00010", "00010", "01110"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
};

function fillRect(png, x0, y0, w, h, r, g, b) {
  for (let y = Math.max(0, y0); y < Math.min(png.height, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(png.width, x0 + w); x++) {
      const idx = (png.width * y + x) << 2;
      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = 255;
    }
  }
}

function drawText(png, text, startX, startY, scale, r, g, b) {
  const upper = text.toUpperCase();
  let x = startX;
  for (const ch of upper) {
    const glyph = FONT_5X7[ch] || FONT_5X7[" "];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === "1") {
          fillRect(png, x + gx * scale, startY + gy * scale, scale, scale, r, g, b);
        }
      }
    }
    x += 7 * scale;
  }
}

export function renderReceiptPng(outPath, { bannerColor, lines }) {
  const width = 1280;
  const height = 740;
  const png = new PNG({ width, height });

  // Clean crisp white background
  fillRect(png, 0, 0, width, height, 255, 255, 255);
  // Subtle outer frame
  fillRect(png, 20, 20, width - 40, 4, 203, 213, 225);
  fillRect(png, 20, height - 24, width - 40, 4, 203, 213, 225);
  fillRect(png, 20, 20, 4, height - 40, 203, 213, 225);
  fillRect(png, width - 24, 20, 4, height - 40, 203, 213, 225);

  // Header strip
  fillRect(png, 24, 24, width - 48, 96, bannerColor[0], bannerColor[1], bannerColor[2]);
  drawText(png, "SAMPLE TEST RECEIPT", 54, 52, 5, 255, 255, 255);

  // Body lines (black text on pure white for peak OCR accuracy)
  let y = 166;
  for (const item of lines) {
    const scale = item.scale || 4;
    const color = item.color || [0, 0, 0];
    drawText(png, item.text, 54, y, scale, color[0], color[1], color[2]);
    y += scale * 7 + (item.gap || 36);
  }

  // Watermark footer
  fillRect(png, 24, height - 92, width - 48, 66, 241, 245, 249);
  drawText(png, "NOT A REAL TRANSACTION - DEV ONLY", 54, height - 70, 3, 71, 85, 105);

  // Subtle 3x3 smoothing pass so Tesseract LSTM recognizes glyphs cleanly instead of jagged squares
  const smoothed = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (width * y + x) << 2;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        smoothed.data[idx] = png.data[idx];
        smoothed.data[idx + 1] = png.data[idx + 1];
        smoothed.data[idx + 2] = png.data[idx + 2];
        smoothed.data[idx + 3] = 255;
        continue;
      }
      let r = 0, g = 0, b = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nIdx = (width * (y + dy) + (x + dx)) << 2;
          const weight = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
          r += png.data[nIdx] * weight;
          g += png.data[nIdx + 1] * weight;
          b += png.data[nIdx + 2] * weight;
        }
      }
      smoothed.data[idx] = Math.round(r / 16);
      smoothed.data[idx + 1] = Math.round(g / 16);
      smoothed.data[idx + 2] = Math.round(b / 16);
      smoothed.data[idx + 3] = 255;
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const buffer = PNG.sync.write(smoothed);
  fs.writeFileSync(outPath, buffer);
  return buffer;
}

export const SAMPLE_RECEIPTS_SPEC = [
  {
    filename: "sample-receipt-valid.png",
    bannerColor: [16, 185, 129],
    expectedRef: "421098765432",
    expectedAmount: 500,
    expectedUpi: "demo.eventhub@dummybank",
    lines: [
      { text: "PAYMENT SUCCESSFUL", scale: 4, color: [5, 150, 105], gap: 34 },
      { text: "AMOUNT: INR 500.00", scale: 4, color: [15, 23, 42], gap: 32 },
      { text: "UTR: 421098765432", scale: 3, gap: 28 },
      { text: "TO: demo.eventhub@dummybank", scale: 3, gap: 28 },
      { text: "PAYER: SAMPLE PARTICIPANT 01", scale: 3, gap: 28 },
      { text: "DATE: 15 MAR 2026 10:42 AM", scale: 3, gap: 22 },
    ],
  },
  {
    filename: "sample-receipt-mismatch.png",
    bannerColor: [245, 158, 11],
    expectedRef: "421098760099",
    expectedAmount: 250,
    expectedUpi: "demo.eventhub@dummybank",
    lines: [
      { text: "PAYMENT SUCCESSFUL", scale: 4, color: [5, 150, 105], gap: 34 },
      { text: "AMOUNT: INR 250.00", scale: 4, color: [15, 23, 42], gap: 32 },
      { text: "UTR: 421098760099", scale: 3, gap: 28 },
      { text: "TO: demo.eventhub@dummybank", scale: 3, gap: 28 },
      { text: "PAYER: SAMPLE PARTICIPANT 02", scale: 3, gap: 28 },
      { text: "DATE: 16 MAR 2026 02:15 PM", scale: 3, gap: 22 },
    ],
  },
  {
    filename: "sample-receipt-failed.png",
    bannerColor: [220, 38, 38],
    expectedRef: "421098769999",
    expectedAmount: 500,
    expectedUpi: "demo.eventhub@dummybank",
    lines: [
      { text: "PAYMENT FAILED", scale: 4, color: [185, 28, 28], gap: 34 },
      { text: "AMOUNT: INR 500.00", scale: 4, color: [15, 23, 42], gap: 32 },
      { text: "UTR: 421098769999", scale: 3, gap: 28 },
      { text: "TO: demo.eventhub@dummybank", scale: 3, gap: 28 },
      { text: "STATUS: DECLINED BY BANK", scale: 3, gap: 28 },
      { text: "DATE: 17 MAR 2026 09:05 AM", scale: 3, gap: 22 },
    ],
  },
];

export function generateAllSampleReceipts(outputDir) {
  const dir = outputDir || path.resolve(process.cwd(), "storage", "sample-receipts");
  const results = [];
  for (const spec of SAMPLE_RECEIPTS_SPEC) {
    const outPath = path.join(dir, spec.filename);
    const buffer = renderReceiptPng(outPath, spec);
    results.push({ ...spec, path: outPath, size: buffer.length });
  }
  return results;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("generate-sample-receipts.mjs")) {
  const generated = generateAllSampleReceipts();
  console.log(`[receipts:generate] Generated ${generated.length} watermarked sample receipt PNGs:`);
  for (const g of generated) {
    console.log(`  - ${g.path} (${g.size} bytes)`);
  }
}
