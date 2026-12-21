import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { announcementSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const announcements = await getDataLayer().announcements.listAllAdmin();
  return NextResponse.json({ announcements });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin", "organizer"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = announcementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid announcement data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const created = await getDataLayer().announcements.create({
    event_id: d.event_id ?? null,
    title: d.title,
    body: d.body,
    priority: d.priority,
    published: d.published,
    pinned: d.pinned,
  });

  await logAudit({
    adminUserId: auth.admin.id,
    action: "announcement.created",
    entityType: "announcement",
    entityId: created.id,
    details: { title: d.title },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ announcement: created }, { status: 201 });
}
