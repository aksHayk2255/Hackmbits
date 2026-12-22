import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import { checkRateLimit, getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { statusLookupSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`status:${ip}`, 30, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many lookup attempts. Retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = statusLookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter both a valid registration code and team leader email." },
      { status: 400 }
    );
  }

  const repo = getDataLayer();
  const regCode = parsed.data.registration_code.toUpperCase();
  const leaderEmail = parsed.data.leader_email.toLowerCase();

  const reg = await repo.registrations.findStatusLookup(regCode, leaderEmail);

  if (!reg) {
    return NextResponse.json(
      { error: "No matching registration found for that code and leader email." },
      { status: 404 }
    );
  }

  const [members, submissions] = await Promise.all([
    repo.participants.listPublicRosterByTeam(reg.team_id),
    repo.payments.listPublicSummaryByRegistration(reg.id),
  ]);

  return NextResponse.json(
    {
      registration: {
        registration_code: reg.registration_code,
        status: reg.status,
        review_status: reg.review_status || "pending",
        review_reason: reg.review_status === "declined" ? reg.review_reason || "" : "",
        review_decided_at: reg.review_decided_at ?? null,
        amount_due: reg.amount_due,
        payment_required: Boolean(reg.payment_required),
        is_sample: Boolean(reg.is_sample),
        created_at: reg.created_at,
        updated_at: reg.updated_at,
        event_title: reg.event_title,
        event_slug: reg.event_slug,
        date_label: reg.date_label,
        venue: reg.venue,
        team_code: reg.team_code,
        team_name: reg.team_name,
        institution: reg.institution,
        track: reg.track,
      },
      members,
      submissions,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
