import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import {
  calculateFeePerTeam,
  resolveConfiguredFeePerTeam,
} from "@/lib/hackmbits-content";
import { getCustomPaymentQrDataUrl } from "@/lib/payment-qr-store";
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

  const [config, uploadedQr, settings] = await Promise.all([
    getActivePaymentConfig(reg.event_id),
    getCustomPaymentQrDataUrl(),
    getSettingsMap(),
  ]);

  const feePerTeam = resolveConfiguredFeePerTeam(settings);
  const memberCount = Number(reg.member_count || 0);
  // Always apply flat server-side team registration fee (never trusts browser amount)
  const authoritativeAmount = calculateFeePerTeam(memberCount, feePerTeam);

  const upiId =
    config?.upi_id && !isPlaceholderOrEmpty(config.upi_id) ? config.upi_id : "";
  const payeeName =
    config?.upi_payee_name && !isPlaceholderOrEmpty(config.upi_payee_name)
      ? config.upi_payee_name
      : "IEDC MBITS";

  const upiUri = upiId
    ? buildUpiUri({
        upiId,
        payeeName,
        amount: authoritativeAmount,
        note: reg.registration_code,
      })
    : "";

  // Always generate dynamic amount-locked QR from upi://pay URI when UPI ID is configured.
  // Fall back to static uploaded QR only when no UPI ID is configured.
  const generatedQr = upiUri ? await generateQrDataUrl(upiUri) : "";
  const qrDataUrl = generatedQr || uploadedQr;

  return NextResponse.json({
    registration: {
      registration_code: reg.registration_code,
      team_name: reg.team_name,
      team_code: reg.team_code,
      event_title: reg.event_title,
      event_slug: reg.event_slug,
      status: reg.status,
      member_count: memberCount,
      fee_per_team: feePerTeam,
      amount_due: authoritativeAmount,
      registration_fee_label: reg.registration_fee_label,
      payment_required: authoritativeAmount > 0 || Boolean(reg.payment_required),
      is_sample: Boolean(reg.is_sample),
    },
    paymentConfig:
      upiId || uploadedQr
        ? {
            upi_id: upiId,
            upi_payee_name: payeeName,
            uses_placeholder_upi: !upiId && !uploadedQr,
            qr_source: generatedQr ? "generated" : uploadedQr ? "uploaded" : "none",
            upi_uri: upiUri,
            qr_data_url: qrDataUrl,
          }
        : null,
  });
}
