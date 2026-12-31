import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import { sendNotificationSafely } from "@/lib/email";
import { env } from "@/lib/env";
import {
  calculateFeePerTeam,
  resolveConfiguredFeePerTeam,
} from "@/lib/hackmbits-content";
import { getActivePaymentConfig, getSettingsMap } from "@/lib/repositories";
import {
  checkRateLimit,
  generateCode,
  getClientIp,
  verifyCsrfOrigin,
} from "@/lib/security";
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
  const rawTransactionRef = String(formData.get("transaction_ref") || "").trim().slice(0, 80);
  const rawAmountClaimed = Number(formData.get("amount_claimed") || 0);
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

  if (rawTransactionRef && rawTransactionRef.length < 4) {
    return NextResponse.json(
      { error: "If provided, transaction reference must be at least 4 characters." },
      { status: 400 }
    );
  }
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "Please upload a payment screenshot (PNG, JPG, JPEG, or WEBP)." },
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
      { error: "This payment has already been approved." },
      { status: 409 }
    );
  }
  if (reg.status === "cancelled") {
    return NextResponse.json(
      { error: "This registration has been cancelled." },
      { status: 409 }
    );
  }

  // Prevent duplicate pending uploads while administrator review is already in progress.
  // Re-uploads are allowed whenever the latest submission is rejected or flagged (re-upload requested).
  const existingSubs = await repo.payments.listPublicSummaryByRegistration(reg.id);
  const latestSub = existingSubs[0];
  if (latestSub && latestSub.verification_status === "pending") {
    return NextResponse.json(
      {
        error:
          "Your payment screenshot is already awaiting administrator verification. You may upload again only if rejected or re-upload is requested.",
      },
      { status: 409 }
    );
  }

  // Strict server-side flat team fee (never trusts any payment amount supplied by the browser).
  const [settings, registeredMembers] = await Promise.all([
    getSettingsMap().catch(() => ({} as Record<string, string>)),
    repo.participants.listByTeam(reg.team_id).catch(() => []),
  ]);
  const feePerTeam = resolveConfiguredFeePerTeam(settings);
  const amountClaimed = calculateFeePerTeam(registeredMembers.length || 1, feePerTeam) || (Number.isFinite(rawAmountClaimed) && rawAmountClaimed > 0 ? rawAmountClaimed : 0);

  if (amountClaimed <= 0 || amountClaimed > 1000000) {
    return NextResponse.json(
      { error: "No valid payable registration fee is configured for this team." },
      { status: 400 }
    );
  }

  // If participant did not enter a UTR reference, generate a unique non-PII manual reference
  const transactionRef = rawTransactionRef || generateCode("MAN", 10);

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

  const [config, dupShaCount] = await Promise.all([
    getActivePaymentConfig(reg.event_id),
    repo.payments.countDuplicateScreenshotHash(stored.sha256, reg.id),
  ]);

  if (dupShaCount > 0) {
    await deleteStoredPaymentScreenshot(stored.storageKey).catch(() => {});
    return NextResponse.json(
      {
        error:
          "This exact payment screenshot has already been submitted by another registration. Please upload your own payment screenshot.",
      },
      { status: 409 }
    );
  }

  // Purely manual verification: ZERO OCR processing, ZERO automated screenshot analysis.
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
      ocr_status: "skipped",
      ocr_raw_text: "",
      ocr_extracted_ref: "",
      ocr_extracted_amount: null,
      ocr_extracted_upi: "",
      ocr_extracted_date: "",
      ocr_confidence: 0,
      ocr_match_score: 0,
      ocr_flags: [],
      verification_status: "pending",
    });

    await sendNotificationSafely({
      to: leaderEmail,
      template: "payment_submission_received",
      branding: {
        eventName: settings.event_name || "HACKMBITS 2027",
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
        verification_status: "pending",
        message: "PAYMENT SUBMITTED SUCCESSFULLY. Your payment is awaiting administrator verification.",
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
