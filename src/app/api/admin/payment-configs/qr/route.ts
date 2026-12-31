import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import {
  deleteCustomPaymentQrDataUrl,
  MAX_UPI_QR_BYTES,
  saveCustomPaymentQrDataUrl,
} from "@/lib/payment-qr-store";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { validateAndSanitizeImageBuffer } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const fileEntry = formData.get("qr_image");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "Please select a QR code image (PNG, JPG, JPEG, or WEBP)." },
      { status: 400 }
    );
  }

  // Validate size BEFORE buffering bytes
  if (fileEntry.size <= 0) {
    return NextResponse.json({ error: "Uploaded QR image is empty." }, { status: 400 });
  }
  if (fileEntry.size > MAX_UPI_QR_BYTES) {
    return NextResponse.json(
      { error: "QR image must be 2 MB or smaller." },
      { status: 413 }
    );
  }

  const buffer = Buffer.from(await fileEntry.arrayBuffer());
  let validated;
  try {
    validated = validateAndSanitizeImageBuffer(buffer);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid QR code image." },
      { status: 400 }
    );
  }

  const dataUrl = `data:${validated.mime};base64,${validated.buffer.toString("base64")}`;
  try {
    await saveCustomPaymentQrDataUrl(dataUrl);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not store QR image." },
      { status: 500 }
    );
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "payment_qr.uploaded",
    entityType: "payment_config",
    entityId: "custom_qr",
    details: { mime: validated.mime, size: validated.size, sha256: validated.sha256 },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, qr_data_url: dataUrl, qr_source: "uploaded" });
}

export async function DELETE(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  await deleteCustomPaymentQrDataUrl();

  await logAudit({
    adminUserId: auth.admin.id,
    action: "payment_qr.removed",
    entityType: "payment_config",
    entityId: "custom_qr",
    details: {},
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
