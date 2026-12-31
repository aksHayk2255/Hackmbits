import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import { getCustomPaymentQrDataUrl } from "@/lib/payment-qr-store";
import { buildUpiUri, generateQrDataUrl, isPlaceholderOrEmpty } from "@/lib/qr";
import { getActivePaymentConfig } from "@/lib/repositories";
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

  const [config, uploadedQr] = await Promise.all([
    getActivePaymentConfig(reg.event_id),
    getCustomPaymentQrDataUrl(),
  ]);

  let qrDataUrl = uploadedQr;
  let upiUri = "";
  if (config) {
    upiUri = buildUpiUri({
      upiId: config.upi_id,
      payeeName: config.upi_payee_name || "IEDC MBITS",
      amount: reg.amount_due,
      note: reg.registration_code,
    });
    if (!qrDataUrl && !isPlaceholderOrEmpty(config.upi_id)) {
      qrDataUrl = await generateQrDataUrl(upiUri);
    }
  }

  // Return ONLY Google Pay / UPI info needed by participants (zero bank/internal fields).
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
    paymentConfig:
      config || uploadedQr
        ? {
            upi_id:
              config?.upi_id && !isPlaceholderOrEmpty(config.upi_id)
                ? config.upi_id
                : "",
            upi_payee_name:
              config?.upi_payee_name && !isPlaceholderOrEmpty(config.upi_payee_name)
                ? config.upi_payee_name
                : "IEDC MBITS",
            uses_placeholder_upi: !config || isPlaceholderOrEmpty(config.upi_id),
            qr_source: uploadedQr ? "uploaded" : qrDataUrl ? "generated" : "none",
            upi_uri: upiUri,
            qr_data_url: qrDataUrl,
          }
        : null,
  });
}
