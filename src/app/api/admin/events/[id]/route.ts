import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getEventById } from "@/lib/repositories";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { eventSchema, parseEntityId } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const eventId = parseEntityId(id);
  if (!eventId) {
    return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  }
  const event = await getEventById(eventId);
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  return NextResponse.json({ event });
}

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
  const eventId = parseEntityId(id);
  if (!eventId) {
    return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid event data." },
      { status: 400 }
    );
  }

  const repo = getDataLayer();
  if (!(await repo.events.existsById(eventId))) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const d = parsed.data;
  if (await repo.events.existsBySlug(d.slug, eventId)) {
    return NextResponse.json(
      { error: `Another event already uses slug "${d.slug}".` },
      { status: 409 }
    );
  }

  await repo.events.update(eventId, d);

  await logAudit({
    adminUserId: auth.admin.id,
    action: "event.updated",
    entityType: "event",
    entityId: eventId,
    details: { slug: d.slug, status: d.status },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ event: await getEventById(eventId) });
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
  const eventId = parseEntityId(id);
  if (!eventId) {
    return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  }

  const deleted = await getDataLayer().events.delete(eventId);
  if (!deleted) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "event.deleted",
    entityType: "event",
    entityId: eventId,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
