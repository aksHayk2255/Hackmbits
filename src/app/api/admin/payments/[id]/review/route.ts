import { NextRequest, NextResponse } from "next/server";
import { isSupabaseAuthMode, logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { sendNotificationSafely } from "@/lib/email";
import { env } from "@/lib/env";
import { getSettingsMap } from "@/lib/repositories";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { parseEntityId, paymentReviewSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin", "verifier"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const submissionId = parseEntityId(id);
  if (!submissionId) {
    return NextResponse.json({ error: "Invalid payment submission ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = paymentReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification action." }, { status: 400 });
  }

  if (
    (parsed.data.verification_status === "rejected" ||
      parsed.data.verification_status === "flagged") &&
    !parsed.data.admin_notes.trim()
  ) {
    return NextResponse.json(
      {
        error:
          parsed.data.verification_status === "flagged"
            ? "Please enter a reason for requesting a re-upload."
            : "Please enter a rejection reason so the participant knows what to fix.",
      },
      { status: 400 }
    );
  }

  const repo = getDataLayer();
  const sub = await repo.payments.findByIdBasic(submissionId);
  if (!sub) {
    return NextResponse.json({ error: "Payment submission not found." }, { status: 404 });
  }

  const ip = getClientIp(req);
  try {
    // Reviewer identity is always taken strictly from the verified server session (auth.admin.id)
    await repo.payments.reviewPaymentAtomic({
      submission_id: submissionId,
      registration_id: sub.registration_id,
      verification_status: parsed.data.verification_status,
      admin_notes: parsed.data.admin_notes,
      reviewed_by: auth.admin.id,
      ip_address: ip,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : "Could not review payment.";
    if (
      [
        "ALREADY_APPROVED",
        "REGISTRATION_ALREADY_VERIFIED",
        "DUPLICATE_APPROVED_UTR",
        "DUPLICATE_APPROVED_SCREENSHOT",
        "REGISTRATION_CANCELLED",
      ].includes(code)
    ) {
      return NextResponse.json({ error: code }, { status: 409 });
    }
    if (code === "FORBIDDEN_REVIEWER") {
      return NextResponse.json({ error: "Insufficient permissions." }, { status: 403 });
    }
    return NextResponse.json({ error: code }, { status: 400 });
  }

  // In Supabase mode, review_payment_atomic already inserts audit_logs inside the same transaction.
  if (!isSupabaseAuthMode()) {
    await logAudit({
      adminUserId: auth.admin.id,
      action: `payment.${parsed.data.verification_status}`,
      entityType: "payment_submission",
      entityId: submissionId,
      details: {
        registration_id: sub.registration_id,
        admin_notes: parsed.data.admin_notes,
      },
      ipAddress: ip,
    });
  }

  // Best-effort non-blocking email notification for approved/rejected/flagged reviews
  if (
    parsed.data.verification_status === "approved" ||
    parsed.data.verification_status === "rejected" ||
    parsed.data.verification_status === "flagged"
  ) {
    const allAdminSubs = await repo.payments
      .listAdmin("all")
      .catch(() => []);
    const matchedSub = allAdminSubs.find((s) => String(s.id) === String(submissionId));
    if (matchedSub?.leader_email) {
      const settings = await getSettingsMap().catch(() => ({} as Record<string, string>));
      const branding = {
        eventName: settings.event_name || matchedSub.event_title || "[EVENT_NAME]",
        collegeName: settings.college_name,
        iedcName: settings.iedc_name,
        contactEmail: settings.contact_email,
        baseUrl: env.appBaseUrl,
      };
      if (parsed.data.verification_status === "approved") {
        await sendNotificationSafely({
          to: matchedSub.leader_email,
          template: "payment_approved",
          branding,
          data: {
            teamName: matchedSub.team_name,
            registrationCode: matchedSub.registration_code,
            transactionRef: matchedSub.transaction_ref,
          },
          dedupeKey: `pay_approved:${submissionId}`,
        });
      } else if (parsed.data.verification_status === "rejected") {
        await sendNotificationSafely({
          to: matchedSub.leader_email,
          template: "payment_rejected",
          branding,
          data: {
            teamName: matchedSub.team_name,
            registrationCode: matchedSub.registration_code,
            reason: parsed.data.admin_notes,
          },
          dedupeKey: `pay_rejected:${submissionId}:${matchedSub.updated_at}`,
        });
      } else if (parsed.data.verification_status === "flagged") {
        await sendNotificationSafely({
          to: matchedSub.leader_email,
          template: "payment_resubmission_requested",
          branding,
          data: {
            teamName: matchedSub.team_name,
            registrationCode: matchedSub.registration_code,
            reason: parsed.data.admin_notes || "Additional verification required.",
          },
          dedupeKey: `pay_flagged:${submissionId}:${matchedSub.updated_at}`,
        });
      }
    }
  }

  return NextResponse.json({ ok: true });
}
