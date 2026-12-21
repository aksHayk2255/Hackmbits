import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { runReceiptOcr } from "@/lib/ocr/engine";
import { evaluatePaymentMatch } from "@/lib/ocr/matcher";
import { getActivePaymentConfig } from "@/lib/repositories";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { readStoredPaymentScreenshot } from "@/lib/uploads";
import { parseEntityId } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin", "verifier"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const submissionId = parseEntityId(id);
  if (!submissionId) {
    return NextResponse.json({ error: "Invalid payment submission ID." }, { status: 400 });
  }

  const repo = getDataLayer();
  const sub = await repo.payments.findForOcr(submissionId);
  if (!sub) {
    return NextResponse.json({ error: "Payment submission not found." }, { status: 404 });
  }

  const buffer = await readStoredPaymentScreenshot(sub.screenshot_path);
  if (!buffer) {
    return NextResponse.json(
      { error: "Stored screenshot file could not be found." },
      { status: 404 }
    );
  }

  const ocrResult = await runReceiptOcr(buffer);

  const [config, dupRefCount, dupShaCount] = await Promise.all([
    getActivePaymentConfig(sub.event_id),
    repo.payments.countDuplicateTransactionRef(sub.transaction_ref, sub.registration_id),
    repo.payments.countDuplicateScreenshotHash(sub.screenshot_sha256, sub.registration_id),
  ]);

  const match = evaluatePaymentMatch({
    claimedRef: sub.transaction_ref,
    expectedAmount: sub.amount_due,
    claimedAmount: sub.amount_claimed,
    configuredUpiId: config?.upi_id || "",
    ocrConfidence: ocrResult.confidence,
    ocrCompleted: ocrResult.status === "completed",
    parsed: ocrResult.parsed,
    duplicateRefCount: dupRefCount,
    duplicateScreenshotCount: dupShaCount,
  });

  await repo.payments.updateOcrResult(submissionId, {
    ocr_status: ocrResult.status,
    ocr_raw_text: ocrResult.rawText,
    ocr_extracted_ref: ocrResult.parsed.transactionRef,
    ocr_extracted_amount: ocrResult.parsed.amount,
    ocr_extracted_upi: ocrResult.parsed.upiId,
    ocr_extracted_date: ocrResult.parsed.dateText,
    ocr_confidence: ocrResult.confidence,
    ocr_match_score: match.score,
    ocr_flags: match.flags,
  });

  await logAudit({
    adminUserId: auth.admin.id,
    action: "payment.ocr_rerun",
    entityType: "payment_submission",
    entityId: submissionId,
    details: { ocr_status: ocrResult.status, score: match.score },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    ocr_status: ocrResult.status,
    ocr_raw_text: ocrResult.rawText,
    ocr_extracted_ref: ocrResult.parsed.transactionRef,
    ocr_extracted_amount: ocrResult.parsed.amount,
    ocr_extracted_upi: ocrResult.parsed.upiId,
    ocr_extracted_date: ocrResult.parsed.dateText,
    ocr_confidence: ocrResult.confidence,
    ocr_match_score: match.score,
    ocr_flags: match.flags,
    error: ocrResult.error,
  });
}
