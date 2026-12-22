import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import { sendNotificationSafely } from "@/lib/email";
import { env } from "@/lib/env";
import { getEventById, getPublishedEvents, getSettingsMap } from "@/lib/repositories";
import {
  checkRateLimit,
  generateCode,
  getClientIp,
  verifyCsrfOrigin,
} from "@/lib/security";
import { registrationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`register:${ip}`, 15, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many registration attempts. Retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const settings = await getSettingsMap();
  if (settings.registration_enabled_globally === "false") {
    return NextResponse.json(
      { error: "Public registrations are currently paused by the organizers." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please fix the validation errors below.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const event = data.event_id
    ? await getEventById(data.event_id)
    : (await getPublishedEvents()).find(
        (e) => e.registration_open && e.status === "published"
      ) ?? null;
  if (!event || event.status !== "published" || !event.registration_open) {
    return NextResponse.json(
      { error: "No event is currently open for registration." },
      { status: 400 }
    );
  }

  if (
    data.members.length < event.team_size_min ||
    data.members.length > event.team_size_max
  ) {
    return NextResponse.json(
      {
        error: `Team size must be between ${event.team_size_min} and ${event.team_size_max} participant(s) for this event.`,
      },
      { status: 400 }
    );
  }

  // Ensure unique emails within the submitted team
  const lowerEmails = data.members.map((m) => m.email.toLowerCase());
  if (new Set(lowerEmails).size !== lowerEmails.length) {
    return NextResponse.json(
      { error: "Each team member must have a unique email address." },
      { status: 400 }
    );
  }

  const repo = getDataLayer();

  // Check for existing active registration using any of the submitted emails for the same event
  for (const email of lowerEmails) {
    const dup = await repo.participants.findActiveByEventAndEmail(event.id, email);
    if (dup) {
      return NextResponse.json(
        {
          error: `Email "${email}" is already registered for this event.`,
        },
        { status: 409 }
      );
    }
  }

  // Capacity check + atomic insert
  try {
    const result = await repo.registrations.registerTeamAtomic({
      event_id: event.id,
      max_teams: event.max_teams,
      team_code: generateCode("TM", 6),
      team_name: data.team_name,
      institution: data.institution,
      track: data.track,
      registration_code: generateCode("EVT", 6),
      amount_due: event.registration_fee,
      payment_required: event.registration_fee > 0,
      members: data.members,
    });

    await sendNotificationSafely({
      to: result.leader_email,
      template: "registration_confirmation",
      branding: {
        eventName: settings.event_name || event.title,
        collegeName: settings.college_name,
        iedcName: settings.iedc_name,
        contactEmail: settings.contact_email,
        baseUrl: env.appBaseUrl,
      },
      data: {
        teamName: data.team_name,
        registrationCode: result.registration_code,
        amountDue: result.amount_due,
        paymentRequired: result.payment_required,
      },
      dedupeKey: `reg_confirm:${result.registration_code}`,
    });

    return NextResponse.json(
      {
        registration_code: result.registration_code,
        team_code: result.team_code,
        status: result.status,
        review_status: "pending",
        payment_required: result.payment_required,
        amount_due: result.amount_due,
        leader_email: result.leader_email,
        message:
          "Your registration has been submitted successfully and is awaiting administrator approval.",
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "CAPACITY_FULL") {
      return NextResponse.json(
        { error: "Maximum team capacity has been reached for this event." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Could not complete registration. Please try again." },
      { status: 500 }
    );
  }
}
