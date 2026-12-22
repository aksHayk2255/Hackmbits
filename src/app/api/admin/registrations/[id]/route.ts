import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { deleteStoredPaymentScreenshot } from "@/lib/uploads";
import { parseEntityId, registrationStatusUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin", "organizer", "verifier"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const regId = parseEntityId(id);
  if (!regId) {
    return NextResponse.json({ error: "Invalid registration ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = registrationStatusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status update payload." }, { status: 400 });
  }

  // Verifiers may only transition payment-review statuses, never cancel/waitlist/draft
  if (
    auth.admin.role === "verifier" &&
    !["pending_payment", "payment_submitted", "verified", "rejected"].includes(
      parsed.data.status
    )
  ) {
    return NextResponse.json(
      { error: "Verifiers cannot set this registration status." },
      { status: 403 }
    );
  }

  const updated = await getDataLayer().registrations.updateStatus(
    regId,
    parsed.data.status,
    parsed.data.notes,
    auth.admin.id
  );

  if (!updated) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "registration.status_updated",
    entityType: "registration",
    entityId: regId,
    details: { status: parsed.data.status },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const regId = parseEntityId(id);
  if (!regId) {
    return NextResponse.json({ error: "Invalid registration ID." }, { status: 400 });
  }

  const res = await getDataLayer().registrations.deleteCascadeById(regId);
  if (!res.deleted) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  for (const key of res.screenshot_paths) {
    await deleteStoredPaymentScreenshot(key).catch(() => {});
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "registration.deleted",
    entityType: "registration",
    entityId: regId,
    details: {
      registration_code: res.registration_code,
      team_name: res.team_name,
      deleted_screenshots: res.screenshot_paths.length,
    },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
