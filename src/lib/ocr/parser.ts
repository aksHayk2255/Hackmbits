export interface ParsedReceiptFields {
  transactionRef: string;
  amount: number | null;
  upiId: string;
  dateText: string;
  statusHint: "success" | "failed" | "pending" | "unknown";
  candidates: {
    refs: string[];
    amounts: number[];
    upis: string[];
  };
}

/**
 * Extracts structured payment receipt fields from raw OCR text.
 * Supports common UPI app layouts (Google Pay, PhonePe, Paytm, BHIM) and bank transfers.
 */
export function parseReceiptText(rawText: string): ParsedReceiptFields {
  const text = rawText || "";
  const normalized = text.replace(/\r/g, "\n").replace(/[ \t]+/g, " ");
  const lower = normalized.toLowerCase();

  // 1. Status hint
  let statusHint: ParsedReceiptFields["statusHint"] = "unknown";
  if (/(payment\s+failed|transaction\s+failed|declined|unsuccessful|\bfailed\b)/i.test(lower)) {
    statusHint = "failed";
  } else if (/(processing|pending|initiated)/i.test(lower) && !/(paid|completed|successful)/i.test(lower)) {
    statusHint = "pending";
  } else if (/(successful|success|completed|paid to|payment\s+done|sent\s+to|debited)/i.test(lower)) {
    statusHint = "success";
  }

  // 2. Transaction / UTR / Reference IDs
  const refs: string[] = [];
  const pushRef = (val: string) => {
    const cleaned = val.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (cleaned.length >= 8 && cleaned.length <= 28 && !refs.includes(cleaned)) {
      refs.push(cleaned);
    }
  };

  // Explicit labeled references (UTR, UPI transaction ID, Ref No, Order ID, TXN ID)
  const labeledRefPatterns = [
    /(?:utr|utr\s*no\.?|upi\s*(?:ref(?:erence)?|transaction|txn)\s*(?:id|no\.?)?|ref(?:erence)?\s*(?:id|no\.?|#)|transaction\s*(?:id|no\.?|ref)|txn\s*(?:id|no\.?)|order\s*id|rrn)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\- ]{6,28}[A-Z0-9])/gi,
  ];
  for (const regex of labeledRefPatterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(normalized)) !== null) {
      // Stop at first token that looks like an ID (allow compact digits/letters)
      const firstChunk = m[1].trim().split(/\s+/)[0];
      if (/\d/.test(firstChunk)) {
        pushRef(firstChunk);
      }
      const joined = m[1].replace(/\s+/g, "");
      if (/^\d{12}$/.test(joined)) {
        pushRef(joined);
      }
    }
  }

  // Fallback: standalone 12-digit Indian UPI UTR numbers
  const twelveDigitRegex = /\b(\d{12})\b/g;
  let m12: RegExpExecArray | null;
  while ((m12 = twelveDigitRegex.exec(normalized)) !== null) {
    pushRef(m12[1]);
  }

  // Fallback: alphanumeric TXN-style references containing both letters and >=5 digits
  const alphaNumRefRegex = /\b([A-Z]{2,6}\d{6,18}|T\d{10,20}|TXN[A-Z0-9]{5,18})\b/gi;
  let mAlpha: RegExpExecArray | null;
  while ((mAlpha = alphaNumRefRegex.exec(normalized)) !== null) {
    pushRef(mAlpha[1]);
  }

  // 3. Amounts (₹, Rs, INR, or labeled Amount — tolerating common OCR letter/digit lookalikes)
  const amounts: number[] = [];
  const pushAmount = (rawNum: string) => {
    const cleaned = rawNum
      .replace(/,/g, "")
      .replace(/\bS(?=\d)/gi, "5")
      .replace(/(?<=\d)O(?=\d|\.)/gi, "0")
      .trim();
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 1 && num <= 1000000) {
      const rounded = Math.round(num * 100) / 100;
      if (!amounts.includes(rounded)) amounts.push(rounded);
    }
  };

  const amountPatterns = [
    /(?:₹|rs\.?|inr|imr|ihr)\s*([\dS,]+(?:\.\d{1,2})?)/gi,
    /(?:amount|paid|total|sent)\s*[:\-]?\s*(?:₹|rs\.?|inr|imr|ihr)?\s*([\dS,]+(?:\.\d{1,2})?)/gi,
  ];
  for (const regex of amountPatterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(normalized)) !== null) {
      pushAmount(m[1]);
    }
  }

  // 4. UPI IDs (e.g. name@bank) - exclude common email TLDs
  const upis: string[] = [];
  const upiRegex = /\b([a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9.-]{1,32})\b/g;
  let mUpi: RegExpExecArray | null;
  while ((mUpi = upiRegex.exec(normalized)) !== null) {
    const candidate = mUpi[1].toLowerCase().replace(/[.,;:)]+$/, "");
    // Filter out obvious email addresses ending in .com / .org / .edu / .in / .net / .invalid
    if (/\.(com|org|edu|net|gov|io|co|in|invalid|dev)$/i.test(candidate)) {
      continue;
    }
    if (!upis.includes(candidate)) {
      upis.push(candidate);
    }
  }

  // 5. Date / Time string
  let dateText = "";
  const datePatterns = [
    /\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{4}(?:[, ]+\d{1,2}:\d{2}(?:\s*[AP]M)?)?)\b/i,
    /\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}(?:[, ]+\d{1,2}:\d{2}(?:\s*[AP]M)?)?)\b/,
    /\b(\d{4}[\/\-]\d{2}[\/\-]\d{2}(?:[ T]+\d{2}:\d{2}(?::\d{2})?)?)\b/,
  ];
  for (const regex of datePatterns) {
    const match = normalized.match(regex);
    if (match?.[1]) {
      dateText = match[1].trim();
      break;
    }
  }

  return {
    transactionRef: refs[0] || "",
    amount: amounts.length > 0 ? amounts[0] : null,
    upiId: upis[0] || "",
    dateText,
    statusHint,
    candidates: { refs, amounts, upis },
  };
}
