import type { OcrFlag } from "../types";
import type { ParsedReceiptFields } from "./parser";

export interface MatchInput {
  claimedRef: string;
  expectedAmount: number;
  claimedAmount: number;
  configuredUpiId: string;
  ocrConfidence: number;
  ocrCompleted: boolean;
  parsed: ParsedReceiptFields;
  duplicateRefCount: number;
  duplicateScreenshotCount: number;
}

export interface MatchResult {
  score: number;
  flags: OcrFlag[];
  recommendedStatus: "pending" | "flagged";
}

function normalizeRef(ref: string): string {
  return (ref || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function evaluatePaymentMatch(input: MatchInput): MatchResult {
  const flags: OcrFlag[] = [];
  let score = 0;

  // Duplicate checks take highest priority
  if (input.duplicateRefCount > 0) {
    flags.push({
      code: "DUPLICATE_UTR",
      severity: "error",
      message: `Transaction reference already appears in ${input.duplicateRefCount} other submission(s).`,
    });
    score -= 40;
  }

  if (input.duplicateScreenshotCount > 0) {
    flags.push({
      code: "DUPLICATE_SCREENSHOT",
      severity: "error",
      message: `Identical screenshot file hash matches ${input.duplicateScreenshotCount} other submission(s).`,
    });
    score -= 45;
  }

  // Claimed vs Expected amount check
  if (input.expectedAmount > 0) {
    if (Math.abs(input.claimedAmount - input.expectedAmount) < 0.01) {
      flags.push({
        code: "CLAIMED_AMOUNT_OK",
        severity: "ok",
        message: "Claimed amount matches registration fee.",
      });
      score += 10;
    } else {
      flags.push({
        code: "CLAIMED_AMOUNT_MISMATCH",
        severity: "error",
        message: `Claimed amount (${input.claimedAmount}) does not match expected fee (${input.expectedAmount}).`,
      });
      score -= 20;
    }
  }

  if (!input.ocrCompleted) {
    flags.push({
      code: "OCR_UNAVAILABLE",
      severity: "warn",
      message: "OCR could not extract text automatically. Manual review required.",
    });
    return {
      score: Math.max(0, Math.min(100, score)),
      flags,
      recommendedStatus:
        input.duplicateRefCount > 0 || input.duplicateScreenshotCount > 0
          ? "flagged"
          : "pending",
    };
  }

  // OCR confidence
  if (input.ocrConfidence >= 65) {
    flags.push({
      code: "OCR_CONFIDENCE_GOOD",
      severity: "ok",
      message: `OCR confidence is ${Math.round(input.ocrConfidence)}%.`,
    });
    score += 10;
  } else {
    flags.push({
      code: "LOW_CONFIDENCE",
      severity: "warn",
      message: `OCR confidence is low (${Math.round(input.ocrConfidence)}%). Verify image visually.`,
    });
  }

  // Failure keyword check
  if (input.parsed.statusHint === "failed") {
    flags.push({
      code: "FAILURE_KEYWORD_DETECTED",
      severity: "error",
      message: "Receipt text contains payment failure keywords.",
    });
    score -= 35;
  } else if (input.parsed.statusHint === "pending") {
    flags.push({
      code: "PENDING_KEYWORD_DETECTED",
      severity: "warn",
      message: "Receipt text indicates the payment may still be pending/processing.",
    });
    score -= 10;
  } else if (input.parsed.statusHint === "success") {
    flags.push({
      code: "SUCCESS_KEYWORD_DETECTED",
      severity: "ok",
      message: "Receipt text confirms a successful payment state.",
    });
    score += 15;
  }

  // UTR / Transaction Reference match
  const normClaimed = normalizeRef(input.claimedRef);
  const allExtractedRefs = input.parsed.candidates.refs.map(normalizeRef);
  if (normClaimed && allExtractedRefs.length > 0) {
    if (allExtractedRefs.includes(normClaimed)) {
      flags.push({
        code: "EXACT_REF_MATCH",
        severity: "ok",
        message: "OCR extracted transaction reference exactly matches claimed reference.",
      });
      score += 35;
    } else if (
      allExtractedRefs.some(
        (r) => r.includes(normClaimed.slice(-6)) || normClaimed.includes(r.slice(-6))
      )
    ) {
      flags.push({
        code: "PARTIAL_REF_MATCH",
        severity: "warn",
        message: `Partial reference match detected. OCR saw "${input.parsed.transactionRef}".`,
      });
      score += 15;
    } else {
      flags.push({
        code: "REF_MISMATCH",
        severity: "warn",
        message: `OCR extracted "${input.parsed.transactionRef}" which differs from claimed "${input.claimedRef}".`,
      });
    }
  } else {
    flags.push({
      code: "REF_NOT_FOUND_IN_OCR",
      severity: "warn",
      message: "Could not locate a transaction/UTR reference in the screenshot text.",
    });
  }

  // OCR Amount vs expected/claimed
  if (input.parsed.candidates.amounts.length > 0) {
    const targetAmt = input.expectedAmount > 0 ? input.expectedAmount : input.claimedAmount;
    if (input.parsed.candidates.amounts.some((a) => Math.abs(a - targetAmt) < 0.01)) {
      flags.push({
        code: "AMOUNT_MATCH",
        severity: "ok",
        message: `OCR detected matching amount (${targetAmt}).`,
      });
      score += 20;
    } else {
      flags.push({
        code: "AMOUNT_MISMATCH",
        severity: "warn",
        message: `OCR detected amount(s) ${input.parsed.candidates.amounts.join(", ")} vs expected ${targetAmt}.`,
      });
    }
  } else {
    flags.push({
      code: "AMOUNT_NOT_FOUND_IN_OCR",
      severity: "warn",
      message: "Could not detect payment amount in screenshot text.",
    });
  }

  // UPI ID check (skip if template placeholder)
  const cfgUpi = (input.configuredUpiId || "").trim().toLowerCase();
  if (cfgUpi && !/^\[.+\]$/.test(cfgUpi) && input.parsed.candidates.upis.length > 0) {
    if (input.parsed.candidates.upis.includes(cfgUpi)) {
      flags.push({
        code: "UPI_MATCH",
        severity: "ok",
        message: `Payee UPI ID matches configured ID (${cfgUpi}).`,
      });
      score += 10;
    } else {
      flags.push({
        code: "UPI_MISMATCH",
        severity: "warn",
        message: `OCR saw UPI ID "${input.parsed.upiId}" instead of configured "${cfgUpi}".`,
      });
    }
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const hasError = flags.some((f) => f.severity === "error");

  return {
    score: finalScore,
    flags,
    recommendedStatus: hasError ? "flagged" : "pending",
  };
}
