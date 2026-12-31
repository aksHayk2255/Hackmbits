/**
 * Client-side payment screenshot verifier & Transaction ID extractor.
 *
 * Runs strictly in the user's browser (zero server RAM / CPU load on Render)
 * to:
 *   1. Check whether an uploaded image looks like a genuine UPI / GPay payment
 *      screenshot containing the expected amount (₹800) and/or a Transaction / UTR ID.
 *   2. Automatically extract and return the Transaction / UTR ID to pre-fill
 *      the input field before submission.
 *
 * IMPORTANT: This is a pre-submission quality check ONLY.
 * It NEVER auto-approves payments. All submissions still require manual
 * administrator verification.
 */

export interface PaymentScreenshotCheckResult {
  isValid: boolean;
  amountMatched: boolean;
  detectedAmount: number | null;
  transactionId: string;
  hasPaymentKeywords: boolean;
  reason: string;
  summary: string;
}

const PAYMENT_KEYWORDS_RE =
  /\b(upi|google\s*pay|gpay|phonepe|paytm|bhim|amazon\s*pay|cred|paid|payment|completed|successful|success|sent|debited|transaction|txn|utr|ref|reference|banking\s*name|transfer)\b/i;

const BLACKLIST_TXN_WORDS = new Set([
  "TRANSACTION",
  "REFERENCE",
  "COMPLETED",
  "SUCCESSFUL",
  "GOOGLEPAY",
  "PHONEPE",
  "PAYMENT",
  "TRANSFER",
  "AMOUNT",
  "NUMBER",
  "DETAILS",
  "VERIFIED",
  "CREDITED",
  "DEBITED",
  "PENDING",
]);

function normalizeText(raw: string): string {
  return raw
    .replace(/\u20b9/g, "₹")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function isLikelyTxnId(candidate: string): boolean {
  const cleaned = candidate.trim().toUpperCase();
  if (cleaned.length < 8 || cleaned.length > 32) return false;
  if (!/^[A-Z0-9-]+$/.test(cleaned)) return false;
  if (!/\d/.test(cleaned)) return false; // real UTR / txn IDs always contain digits
  if (BLACKLIST_TXN_WORDS.has(cleaned)) return false;
  // Reject 10-digit Indian mobile numbers starting with 6-9
  if (/^[6-9]\d{9}$/.test(cleaned)) return false;
  return true;
}

/**
 * Pure parser exposed for unit testing without running Tesseract WASM.
 */
export function parsePaymentScreenshotText(
  rawText: string,
  expectedAmount = 800
): PaymentScreenshotCheckResult {
  const text = normalizeText(rawText || "");
  if (text.length < 6) {
    return {
      isValid: false,
      amountMatched: false,
      detectedAmount: null,
      transactionId: "",
      hasPaymentKeywords: false,
      reason:
        "No readable payment details found. Please upload a clear Google Pay / UPI screenshot showing ₹800 or the Transaction / UTR ID.",
      summary: "Could not read text from screenshot.",
    };
  }

  const hasPaymentKeywords = PAYMENT_KEYWORDS_RE.test(text);

  // 1. Extract Transaction / UTR ID (prioritize explicit labeled patterns)
  const txnPatterns: RegExp[] = [
    /UPI\s*transaction\s*ID\s*[:#-]?\s*([A-Za-z0-9]{10,24})/i,
    /Google\s*transaction\s*ID\s*[:#-]?\s*([A-Za-z0-9-]{10,30})/i,
    /UPI\s*Ref(?:erence)?\s*(?:No\.?|Number|ID)?\s*[:#-]?\s*([0-9]{12})/i,
    /UTR\s*(?:No\.?|Number|ID)?\s*[:#-]?\s*([A-Za-z0-9]{10,22})/i,
    /Transaction\s*(?:ID|No\.?|Ref)\s*[:#-]?\s*([A-Za-z0-9-]{8,30})/i,
    /Txn\.?\s*(?:ID|No\.?|Ref)\s*[:#-]?\s*([A-Za-z0-9-]{8,30})/i,
    /Ref(?:erence)?\s*(?:No\.?|Number|ID)\s*[:#-]?\s*([A-Za-z0-9]{10,22})/i,
    // Google Pay sometimes breaks the label onto the line before the 12-digit ID
    /UPI\s*transaction\s*ID[^\d]{0,12}([0-9]{12})/i,
    /Google\s*transaction\s*ID[^A-Za-z0-9]{0,12}([A-Za-z0-9]{10,24})/i,
  ];

  let transactionId = "";
  for (const re of txnPatterns) {
    const m = text.match(re);
    if (m?.[1] && isLikelyTxnId(m[1])) {
      transactionId = m[1].trim().toUpperCase();
      break;
    }
  }

  // Fallback: standalone 12-digit UPI UTR when payment keywords exist
  if (!transactionId && hasPaymentKeywords) {
    const twelveDigitMatches = text.match(/(?<!\d)(\d{12})(?!\d)/g) || [];
    for (const num of twelveDigitMatches) {
      // Skip strings starting with 91 followed by 10-digit mobile number
      if (/^91[6-9]\d{9}$/.test(num)) continue;
      if (isLikelyTxnId(num)) {
        transactionId = num;
        break;
      }
    }
  }

  // 2. Check expected amount (exact boundary match so 1800 / 8000 / 8001 do NOT match 800)
  const amtInt = Math.round(expectedAmount);
  const amtStr = String(amtInt);
  const amtExplicitRe = new RegExp(
    `(?:₹|rs\\.?|inr|\\?|paid|amount|total|sent|debited)\\s*(?<![\\d.,])${amtStr}(?:\\.0{1,2})?(?![\\d])`,
    "i"
  );
  const amtStandaloneDecimalRe = new RegExp(
    `(?<![\\d.,])${amtStr}\\.00(?![\\d])`,
    "i"
  );
  const amtStandaloneWithContextRe = new RegExp(
    `(?<![\\d.,])${amtStr}(?:\\.0{1,2})?(?![\\d])`,
    "i"
  );

  let amountMatched = false;
  let detectedAmount: number | null = null;

  if (
    amtExplicitRe.test(text) ||
    amtStandaloneDecimalRe.test(text) ||
    (hasPaymentKeywords && amtStandaloneWithContextRe.test(text))
  ) {
    amountMatched = true;
    detectedAmount = amtInt;
  }

  // Valid if BOTH amount and txn ID are found, OR either one is found
  const isValid = amountMatched || Boolean(transactionId);

  if (amountMatched && transactionId) {
    return {
      isValid: true,
      amountMatched: true,
      detectedAmount,
      transactionId,
      hasPaymentKeywords,
      reason: "",
      summary: `Verified screenshot: ₹${amtInt} and Transaction ID ${transactionId} detected.`,
    };
  }

  if (amountMatched) {
    return {
      isValid: true,
      amountMatched: true,
      detectedAmount,
      transactionId: "",
      hasPaymentKeywords,
      reason: "",
      summary: `Detected ₹${amtInt} payment. Transaction ID could not be read automatically — you may enter it manually if visible.`,
    };
  }

  if (transactionId) {
    return {
      isValid: true,
      amountMatched: false,
      detectedAmount: null,
      transactionId,
      hasPaymentKeywords,
      reason: "",
      summary: `Detected Transaction ID ${transactionId}. ₹${amtInt} amount was not clearly read — admin will verify it manually.`,
    };
  }

  return {
    isValid: false,
    amountMatched: false,
    detectedAmount: null,
    transactionId: "",
    hasPaymentKeywords,
    reason: `This does not look like a valid ₹${amtInt} payment screenshot. Please upload a clear Google Pay / UPI screenshot showing ₹${amtInt} or the Transaction / UTR ID.`,
    summary: `Neither ₹${amtInt} nor a Transaction / UTR ID was found.`,
  };
}

/**
 * Downscales very large phone screenshots before OCR so recognition stays fast
 * (~1–3s) and smooth on mobile browsers.
 */
async function prepareImageForScan(file: File): Promise<Blob | File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }
  try {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("img_load_failed"));
        el.src = imgUrl;
      });
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      if (scale >= 1) return file;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png", 0.92)
      );
      return blob || file;
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  } catch {
    return file;
  }
}

/**
 * Scans an uploaded payment screenshot in the browser via Tesseract.js WASM
 * (dynamically imported so it never bloats the server bundle or Render RAM).
 */
export async function verifyPaymentScreenshotInBrowser(
  file: File,
  expectedAmount = 800
): Promise<PaymentScreenshotCheckResult> {
  try {
    const prepared = await prepareImageForScan(file);
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    try {
      const { data } = await worker.recognize(prepared);
      return parsePaymentScreenshotText(data?.text || "", expectedAmount);
    } finally {
      await worker.terminate().catch(() => {});
    }
  } catch {
    return {
      isValid: false,
      amountMatched: false,
      detectedAmount: null,
      transactionId: "",
      hasPaymentKeywords: false,
      reason:
        "Could not scan the screenshot automatically. Please check your connection and try a clear PNG/JPG screenshot.",
      summary: "Screenshot scan failed.",
    };
  }
}
