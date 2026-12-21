import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import { buildUpiUri, generateQrDataUrl, isPlaceholderOrEmpty } from "@/lib/qr";
import { getActivePaymentConfig, getSettingsMap } from "@/lib/repositories";
import { checkRateLimit, getClientIp } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`pay-info:${ip}`, 30, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const { code } = await context.params;
  const normalizedCode = (code || "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,32}$/.test(normalizedCode)) {
    return NextResponse.json({ error: "Invalid registration code." }, { status: 400 });
  }

  const reg = await getDataLayer().registrations.findPaymentInfoByCode(normalizedCode);

  if (!reg) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  const [config, settings] = await Promise.all([
    getActivePaymentConfig(reg.event_id),
    getSettingsMap(),
  ]);

  let qrDataUrl = "";
  let upiUri = "";
  if (config) {
    upiUri = buildUpiUri({
      upiId: config.upi_id,
      payeeName: config.upi_payee_name,
      amount: reg.amount_due,
      note: reg.registration_code,
    });
    qrDataUrl = await generateQrDataUrl(upiUri);
  }

  // Intentionally return only public payment instructions required by participants.
  // Never expose internal configuration IDs or administrative metadata.
  // Only include bank transfer fields if explicitly configured & non-placeholder or dummy template mode.
  const hasRealBankDetails =
    config &&
    !config.is_dummy &&
    Boolean(config.bank_account_number) &&
    !isPlaceholderOrEmpty(config.bank_account_number);

  return NextResponse.json({
    registration: {
      registration_code: reg.registration_code,
      team_name: reg.team_name,
      team_code: reg.team_code,
      event_title: reg.event_title,
      event_slug: reg.event_slug,
      status: reg.status,
      amount_due: reg.amount_due,
      registration_fee_label: reg.registration_fee_label,
      payment_required: Boolean(reg.payment_required),
      is_sample: Boolean(reg.is_sample),
    },
    paymentConfig: config
      ? {
          label: config.label,
          upi_id: config.upi_id,
          upi_payee_name: config.upi_payee_name,
          bank_account_name: config.is_dummy || hasRealBankDetails ? config.bank_account_name : "",
          bank_account_number: config.is_dummy || hasRealBankDetails ? config.bank_account_number : "",
          bank_ifsc: config.is_dummy || hasRealBankDetails ? config.bank_ifsc : "",
          bank_name: config.is_dummy || hasRealBankDetails ? config.bank_name : "",
          instructions: config.instructions,
          is_dummy: Boolean(config.is_dummy),
          uses_placeholder_upi: isPlaceholderOrEmpty(config.upi_id),
          upi_uri: upiUri,
          qr_data_url: qrDataUrl,
        }
      : null,
    paymentVerificationNote: settings.payment_verification_note || "",
  });
}
