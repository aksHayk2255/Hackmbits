import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { syncDefaultEventFromSettings } from "@/lib/default-event";
import { getAllSettings } from "@/lib/repositories";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { updateSettingsSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi(["super_admin", "organizer"]);
  if (!auth.ok) return auth.response;

  return NextResponse.json({ settings: await getAllSettings() });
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

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
  }

  const updatedKeys = await getDataLayer().siteSettings.updateMany(
    Object.entries(parsed.data.settings)
  );
  await syncDefaultEventFromSettings().catch(() => {});

  await logAudit({
    adminUserId: auth.admin.id,
    action: "settings.updated",
    entityType: "site_settings",
    entityId: "global",
    details: { updatedKeys },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ settings: await getAllSettings(), updatedKeys });
}
