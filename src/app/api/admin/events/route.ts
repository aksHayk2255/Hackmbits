import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getAllEventsAdmin, getEventById } from "@/lib/repositories";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { eventSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  return NextResponse.json({ events: await getAllEventsAdmin() });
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

  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid event data.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const repo = getDataLayer();
  if (await repo.events.existsBySlug(d.slug)) {
    return NextResponse.json(
      { error: `An event with slug "${d.slug}" already exists.` },
      { status: 409 }
    );
  }

  const eventId = await repo.events.create(d);
  await logAudit({
    adminUserId: auth.admin.id,
    action: "event.created",
    entityType: "event",
    entityId: eventId,
    details: { slug: d.slug, title: d.title },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ event: await getEventById(eventId) }, { status: 201 });
}
