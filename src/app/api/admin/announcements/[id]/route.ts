import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { announcementSchema, parseEntityId } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin", "organizer"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const annId = parseEntityId(id);
  if (!annId) {
    return NextResponse.json({ error: "Invalid announcement ID." }, { status: 400 });
  }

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
  const updated = await getDataLayer().announcements.update(annId, {
    event_id: d.event_id ?? null,
    title: d.title,
    body: d.body,
    priority: d.priority,
    published: d.published,
    pinned: d.pinned,
  });

  if (!updated) {
    return NextResponse.json({ error: "Announcement not found." }, { status: 404 });
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "announcement.updated",
    entityType: "announcement",
    entityId: annId,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ announcement: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin", "organizer"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const annId = parseEntityId(id);
  if (!annId) {
    return NextResponse.json({ error: "Invalid announcement ID." }, { status: 400 });
  }

  const deleted = await getDataLayer().announcements.delete(annId);
  if (!deleted) {
    return NextResponse.json({ error: "Announcement not found." }, { status: 404 });
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "announcement.deleted",
    entityType: "announcement",
    entityId: annId,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
