import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { parseEntityId, registrationDecisionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Independent registration approval / decline endpoint.
 * NEVER modifies `registrations.status` or `payment_submissions`.
 * Only `super_admin` and `organizer` may decide registration approvals;
 * duplicate decisions are prevented atomically (409 Conflict).
 */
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

  const parsed = registrationDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Decision must be either 'approved' or 'declined'." },
      { status: 400 }
    );
  }

  const { decision, reason } = parsed.data;
  const result = await getDataLayer().registrations.decideReview({
    id: regId,
    decision,
    reason: decision === "declined" ? reason : "",
    decidedBy: auth.admin.id,
  });

  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }
    if (result.code === "ALREADY_DECIDED") {
      return NextResponse.json(
        { error: "A registration decision has already been recorded for this team." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      {
        error:
          "Apply migration supabase/migrations/20261222000006_registration_review_status.sql in Supabase SQL Editor to enable independent registration approvals.",
      },
      { status: 503 }
    );
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: `registration.${decision}`,
    entityType: "registration",
    entityId: regId,
    details: {
      decision,
      reason: decision === "declined" ? reason : "",
      decided_by_name: auth.admin.full_name,
      payment_status_unchanged: true,
    },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    ok: true,
    decision,
    decided_by_name: auth.admin.full_name,
    decided_at: new Date().toISOString(),
  });
}
