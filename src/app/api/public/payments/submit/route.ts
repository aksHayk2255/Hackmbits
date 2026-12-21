import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import { sendNotificationSafely } from "@/lib/email";
import { env } from "@/lib/env";
import { runReceiptOcr } from "@/lib/ocr/engine";
import { evaluatePaymentMatch } from "@/lib/ocr/matcher";
import { getActivePaymentConfig, getSettingsMap } from "@/lib/repositories";
import { checkRateLimit, getClientIp, verifyCsrfOrigin } from "@/lib/security";
import {
  deleteStoredPaymentScreenshot,
  storePaymentScreenshot,
} from "@/lib/uploads";
import type { PaymentMethod } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`pay-submit:${ip}`, 15, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many upload attempts. Retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const regCode = String(formData.get("registration_code") || "").trim().toUpperCase();
  const leaderEmail = String(formData.get("leader_email") || "").trim().toLowerCase();
  const methodRaw = String(formData.get("method") || "upi").trim().toLowerCase();
  const transactionRef = String(formData.get("transaction_ref") || "").trim().slice(0, 80);
  const amountClaimed = Number(formData.get("amount_claimed") || 0);
  const payerName = String(formData.get("payer_name") || "").trim().slice(0, 120);
  const paidAtLabel = String(formData.get("paid_at_label") || "").trim().slice(0, 80);
  const fileEntry = formData.get("screenshot");

  if (!regCode || !leaderEmail) {
    return NextResponse.json(
      { error: "Registration code and team leader email are required." },
      { status: 400 }
    );
  }
  if (!["upi", "bank_transfer", "cash", "other"].includes(methodRaw)) {
    return NextResponse.json({ error: "Invalid payment method." }, { status: 400 });
  }
  const method = methodRaw as PaymentMethod;

  if (transactionRef.length < 4) {
    return NextResponse.json(
      { error: "Enter a valid transaction / UTR reference (at least 4 characters)." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(amountClaimed) || amountClaimed <= 0 || amountClaimed > 1000000) {
    return NextResponse.json({ error: "Enter a valid claimed payment amount." }, { status: 400 });
  }
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "Please upload a payment confirmation screenshot (PNG, JPEG, or WEBP)." },
      { status: 400 }
    );
  }

  // Validate upload size BEFORE buffering file bytes into memory
  if (fileEntry.size <= 0) {
    return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
  }
  if (fileEntry.size > env.maxUploadBytes) {
    const mb = Math.round((env.maxUploadBytes / (1024 * 1024)) * 10) / 10;
    return NextResponse.json(
      { error: `Screenshot exceeds the ${mb} MB limit.` },
      { status: 413 }
    );
  }

  const repo = getDataLayer();
  const reg = await repo.registrations.findByCodeAndLeaderEmail(regCode, leaderEmail);

  if (!reg) {
    return NextResponse.json(
      { error: "Registration code and team leader email did not match any record." },
      { status: 404 }
    );
  }

  if (reg.status === "verified") {
    return NextResponse.json(
      { error: "This registration has already been verified." },
      { status: 409 }
    );
  }
  if (reg.status === "cancelled") {
    return NextResponse.json(
      { error: "This registration has been cancelled." },
      { status: 409 }
    );
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  let stored;
  try {
    stored = await storePaymentScreenshot(buffer, {
      eventId: reg.event_id,
      registrationId: reg.id,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid screenshot upload." },
      { status: 400 }
    );
  }

  const [config, dupRefCount, dupShaCount] = await Promise.all([
    getActivePaymentConfig(reg.event_id),
    repo.payments.countDuplicateTransactionRef(transactionRef, reg.id),
    repo.payments.countDuplicateScreenshotHash(stored.sha256, reg.id),
  ]);

  // Run real OCR extraction (never auto-approves payments)
  const ocrResult = await runReceiptOcr(buffer);

  const match = evaluatePaymentMatch({
    claimedRef: transactionRef,
    expectedAmount: reg.amount_due,
    claimedAmount: amountClaimed,
    configuredUpiId: config?.upi_id || "",
    ocrConfidence: ocrResult.confidence,
    ocrCompleted: ocrResult.status === "completed",
    parsed: ocrResult.parsed,
    duplicateRefCount: dupRefCount,
    duplicateScreenshotCount: dupShaCount,
  });

  try {
    const submissionId = await repo.payments.createSubmissionAndMarkRegistration({
      registration_id: reg.id,
      payment_config_id: config?.id ?? null,
      method,
      transaction_ref: transactionRef,
      amount_claimed: amountClaimed,
      payer_name: payerName,
      paid_at_label: paidAtLabel,
      screenshot_path: stored.storageKey,
      screenshot_mime: stored.mime,
      screenshot_size: stored.size,
      screenshot_sha256: stored.sha256,
      ocr_status: ocrResult.status,
      ocr_raw_text: ocrResult.rawText,
      ocr_extracted_ref: ocrResult.parsed.transactionRef,
      ocr_extracted_amount: ocrResult.parsed.amount,
      ocr_extracted_upi: ocrResult.parsed.upiId,
      ocr_extracted_date: ocrResult.parsed.dateText,
      ocr_confidence: ocrResult.confidence,
      ocr_match_score: match.score,
      ocr_flags: match.flags,
      verification_status: match.recommendedStatus,
    });

    const settings = await getSettingsMap().catch(() => ({} as Record<string, string>));
    await sendNotificationSafely({
      to: leaderEmail,
      template: "payment_submission_received",
      branding: {
        eventName: settings.event_name || "[EVENT_NAME]",
        collegeName: settings.college_name,
        iedcName: settings.iedc_name,
        contactEmail: settings.contact_email,
        baseUrl: env.appBaseUrl,
      },
      data: {
        teamName: reg.registration_code,
        registrationCode: reg.registration_code,
        transactionRef,
        amountClaimed,
      },
      dedupeKey: `pay_submit:${submissionId}`,
    });

    return NextResponse.json(
      {
        submission_id: submissionId,
        registration_code: reg.registration_code,
        status: "payment_submitted",
        ocr_status: ocrResult.status,
        ocr_extracted_ref: ocrResult.parsed.transactionRef,
        ocr_extracted_amount: ocrResult.parsed.amount,
        ocr_match_score: match.score,
        verification_status: match.recommendedStatus,
        flags: match.flags,
      },
      { status: 201 }
    );
  } catch (err) {
    // Clean up orphaned private screenshot if DB persistence fails
    await deleteStoredPaymentScreenshot(stored.storageKey).catch(() => {});
    console.error(
      "[payments.submit] Persistence error:",
      err instanceof Error ? err.message : "unknown_error"
    );
    return NextResponse.json(
      {
        error: env.isProduction
          ? "Could not save payment submission. Please try again."
          : err instanceof Error
          ? err.message
          : "Could not save payment submission.",
      },
      { status: 500 }
    );
  }
}
