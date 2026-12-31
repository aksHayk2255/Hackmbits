import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getCustomPaymentQrDataUrl, isValidUpiId } from "@/lib/payment-qr-store";
import { buildUpiUri, generateQrDataUrl } from "@/lib/qr";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { entityIdSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const simpleUpiSchema = z.object({
  id: entityIdSchema.optional(),
  upi_id: z
    .string()
    .trim()
    .min(3, "UPI ID is required.")
    .max(320)
    .refine((v) => isValidUpiId(v), "Enter a valid UPI ID (e.g. name@okaxis)."),
  upi_payee_name: z.string().trim().max(160).optional().default("IEDC MBITS"),
});

export async function GET() {
  const auth = await requireAdminApi(["super_admin", "organizer", "verifier"]);
  if (!auth.ok) return auth.response;

  const [configs, uploadedQr] = await Promise.all([
    getDataLayer().paymentConfigs.listAll(),
    getCustomPaymentQrDataUrl(),
  ]);

  const primary = configs[0] ?? null;
  const upiId = primary?.upi_id && isValidUpiId(primary.upi_id) ? primary.upi_id : "";
  const payeeName = primary?.upi_payee_name || "IEDC MBITS";

  const generatedQr = upiId
    ? await generateQrDataUrl(
        buildUpiUri({ upiId, payeeName, amount: 0, note: "HACKMBITS" })
      )
    : "";

  return NextResponse.json({
    config: {
      id: primary?.id ?? undefined,
      upi_id: primary?.upi_id && !/^\[.*\]$/.test(primary.upi_id) ? primary.upi_id : "",
      upi_payee_name:
        primary?.upi_payee_name && !/^\[.*\]$/.test(primary.upi_payee_name)
          ? primary.upi_payee_name
          : "IEDC MBITS",
      uploaded_qr_data_url: uploadedQr,
      generated_qr_data_url: generatedQr,
      qr_data_url: uploadedQr || generatedQr,
      qr_source: uploadedQr ? "uploaded" : generatedQr ? "generated" : "none",
    },
  });
}

export async function PUT(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = simpleUpiSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please enter a valid UPI ID." },
      { status: 400 }
    );
  }

  const upiId = parsed.data.upi_id.trim();
  const payeeName = parsed.data.upi_payee_name.trim() || "IEDC MBITS";

  const repo = getDataLayer();
  const existing = await repo.paymentConfigs.listAll();
  const targetId = await repo.paymentConfigs.upsert({
    id: parsed.data.id ?? existing[0]?.id,
    event_id: null,
    label: "Google Pay / UPI",
    upi_id: upiId,
    upi_payee_name: payeeName,
    bank_account_name: "",
    bank_account_number: "",
    bank_ifsc: "",
    bank_name: "",
    instructions: "Scan the QR code using Google Pay, pay the displayed registration amount, upload the payment screenshot, and submit for manual verification.",
    is_dummy: false,
    active: true,
  });

  await logAudit({
    adminUserId: auth.admin.id,
    action: "payment_config.saved",
    entityType: "payment_config",
    entityId: targetId,
    details: { upi_id: upiId, payee_name: payeeName },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ id: targetId, ok: true });
}
