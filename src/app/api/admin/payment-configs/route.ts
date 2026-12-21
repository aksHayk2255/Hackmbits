import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { buildUpiUri, generateQrDataUrl } from "@/lib/qr";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { paymentConfigSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi(["super_admin", "organizer", "verifier"]);
  if (!auth.ok) return auth.response;

  const configs = await getDataLayer().paymentConfigs.listAll();

  const enriched = await Promise.all(
    configs.map(async (c) => {
      const uri = buildUpiUri({
        upiId: c.upi_id,
        payeeName: c.upi_payee_name,
        amount: 0,
        note: "SAMPLE",
      });
      const qr_data_url = await generateQrDataUrl(uri);
      return {
        ...c,
        is_dummy: Boolean(c.is_dummy),
        active: Boolean(c.active),
        qr_data_url,
        upi_uri: uri,
      };
    })
  );

  return NextResponse.json({ configs: enriched });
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

  const parsed = paymentConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payment configuration." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const targetId = await getDataLayer().paymentConfigs.upsert({
    id: d.id,
    event_id: d.event_id ?? null,
    label: d.label,
    upi_id: d.upi_id,
    upi_payee_name: d.upi_payee_name,
    bank_account_name: d.bank_account_name,
    bank_account_number: d.bank_account_number,
    bank_ifsc: d.bank_ifsc,
    bank_name: d.bank_name,
    instructions: d.instructions,
    is_dummy: d.is_dummy,
    active: d.active,
  });

  await logAudit({
    adminUserId: auth.admin.id,
    action: "payment_config.saved",
    entityType: "payment_config",
    entityId: targetId,
    details: { label: d.label, is_dummy: d.is_dummy, active: d.active },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ id: targetId, ok: true });
}
