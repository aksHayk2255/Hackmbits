import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDataLayer } from "@/lib/data";
import { ensureDefaultEvent } from "@/lib/default-event";
import { sendNotificationSafely } from "@/lib/email";
import { env } from "@/lib/env";
import {
  calculateFeePerTeam,
  HACKMBITS_DEFAULTS,
  resolveConfiguredFeePerParticipant,
} from "@/lib/hackmbits-content";
import { getCurrentParticipant } from "@/lib/participant-auth";
import { getPublishedEvents, getSettingsMap } from "@/lib/repositories";
import { checkRateLimit, generateCode, getClientIp, verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const extraMemberSchema = z.object({
  full_name: z.string().trim().min(2, "Member name is required.").max(120),
  email: z.string().trim().email("Enter a valid member email.").max(180),
  phone: z.string().trim().min(7, "Enter a valid member phone.").max(24),
  college: z.string().trim().min(2, "Member college is required.").max(200),
  course: z.enum(["B.Tech", "MCA", "BCA"]),
});

const createTeamSchema = z.object({
  team_name: z.string().trim().min(2, "Team name is required.").max(120),
  leader_course: z.enum(["B.Tech", "MCA", "BCA"]).default("B.Tech"),
  additional_members: z.array(extraMemberSchema).max(3, "Maximum 3 additional members (4 total).").default([]),
});

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentParticipant();
  if (!user) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`part-team:${ip}`, 12, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const repo = getDataLayer();
  const settings = await getSettingsMap();
  if (settings.registration_enabled_globally === "false") {
    return NextResponse.json(
      { error: "Registrations are currently closed by the organizers." },
      { status: 403 }
    );
  }

  const existingTeam = await repo.participantAuth.findTeamByLeaderAccount(user.id, user.email);
  if (existingTeam) {
    return NextResponse.json(
      { error: "You have already registered a team with this account." },
      { status: 409 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please check all team details." },
      { status: 400 }
    );
  }

  const published = await getPublishedEvents();
  const event =
    published.find((e) => e.registration_open && e.status === "published") ||
    (await ensureDefaultEvent());

  // Team Leader is always Member #1 (server-authoritative — never trusts client leader fields)
  const members = [
    {
      full_name: user.full_name,
      email: user.email.toLowerCase(),
      phone: user.phone,
      institution: user.college,
      department: parsed.data.leader_course,
      year_of_study: "",
    },
    ...parsed.data.additional_members.map((m) => ({
      full_name: m.full_name,
      email: m.email.toLowerCase(),
      phone: m.phone,
      institution: m.college,
      department: m.course,
      year_of_study: "",
    })),
  ];

  if (members.length < 1 || members.length > 4) {
    return NextResponse.json(
      { error: "Team size must be between 1 and 4 participants (including leader)." },
      { status: 400 }
    );
  }

  // Unique emails within team
  const lowerEmails = members.map((m) => m.email);
  if (new Set(lowerEmails).size !== lowerEmails.length) {
    return NextResponse.json(
      { error: "Each team member must have a unique email address." },
      { status: 400 }
    );
  }

  // Cross-team duplicate check on same event
  for (const email of lowerEmails) {
    const dup = await repo.participants.findActiveByEventAndEmail(event.id, email);
    if (dup) {
      return NextResponse.json(
        { error: `Email "${email}" is already registered for HACKMBITS 2027.` },
        { status: 409 }
      );
    }
  }

  // STRICT SERVER-SIDE FEE CALCULATION (never trusts frontend total amount!)
  const feePerParticipant = resolveConfiguredFeePerParticipant(settings);
  const amountDue = calculateFeePerTeam(members.length, feePerParticipant);

  try {
    // Call registerTeamAtomic (creates team, participants, registration with review_status='pending')
    const result = await repo.registrations.registerTeamAtomic({
      event_id: event.id,
      max_teams: event.max_teams,
      team_code: generateCode("HM", 6),
      team_name: parsed.data.team_name,
      institution: user.college,
      track: "To Be Announced",
      registration_code: generateCode("HMB", 6),
      amount_due: amountDue,
      payment_required: amountDue > 0,
      members,
    });

    // Ensure amount_due & payment_required strictly match server-calculated per-participant fee
    // (PostgreSQL register_team_atomic uses event.registration_fee unless synced)
    if (repo.provider === "supabase" && result.amount_due !== amountDue) {
      const { getSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const adminSb = getSupabaseAdminClient();
      await adminSb
        .from("registrations")
        .update({
          amount_due: amountDue,
          payment_required: amountDue > 0,
          status: "pending_payment",
        })
        .eq("id", String(result.registration_id));
    }

    await sendNotificationSafely({
      to: user.email,
      template: "registration_confirmation",
      branding: {
        eventName: settings.event_name || HACKMBITS_DEFAULTS.editionLabel,
        collegeName: settings.college_name || HACKMBITS_DEFAULTS.institutionShort,
        iedcName: settings.iedc_name || HACKMBITS_DEFAULTS.organizerShort,
        contactEmail: settings.contact_email,
        baseUrl: env.appBaseUrl,
      },
      data: {
        teamName: parsed.data.team_name,
        registrationCode: result.registration_code,
        amountDue,
        paymentRequired: amountDue > 0,
      },
      dedupeKey: `reg_confirm:${result.registration_code}`,
    });

    return NextResponse.json(
      {
        ok: true,
        registration_code: result.registration_code,
        team_code: result.team_code,
        member_count: members.length,
        fee_per_participant: feePerParticipant,
        amount_due: amountDue,
        review_status: "pending",
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "CAPACITY_FULL") {
      return NextResponse.json(
        { error: "Maximum team capacity has been reached." },
        { status: 409 }
      );
    }
    if (err instanceof Error && err.message.includes("DUPLICATE_REGISTRATION_EMAIL")) {
      return NextResponse.json(
        { error: "One or more team member emails are already registered." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Could not create team registration. Please try again." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentParticipant();
  if (!user) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }

  const repo = getDataLayer();
  const teamSummary = await repo.participantAuth.findTeamByLeaderAccount(user.id, user.email);
  if (!teamSummary) {
    return NextResponse.json({ error: "No registered team found." }, { status: 404 });
  }

  if (teamSummary.review_status !== "pending") {
    return NextResponse.json(
      { error: "Team cannot be edited after an administrator decision." },
      { status: 409 }
    );
  }

  const submissions = await repo.payments.listPublicSummaryByRegistration(teamSummary.registration_id);
  const latest = submissions[0];
  if (latest && (latest.verification_status === "approved" || latest.verification_status === "pending")) {
    return NextResponse.json(
      { error: "Team cannot be modified while payment is awaiting verification or already approved." },
      { status: 409 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please check all team details." },
      { status: 400 }
    );
  }

  const members = [
    {
      full_name: user.full_name,
      email: user.email.toLowerCase(),
      phone: user.phone,
      institution: user.college,
      department: parsed.data.leader_course,
      year_of_study: "",
      role: "leader" as const,
    },
    ...parsed.data.additional_members.map((m) => ({
      full_name: m.full_name,
      email: m.email.toLowerCase(),
      phone: m.phone,
      institution: m.college,
      department: m.course,
      year_of_study: "",
      role: "member" as const,
    })),
  ];

  const lowerEmails = members.map((m) => m.email);
  if (new Set(lowerEmails).size !== lowerEmails.length) {
    return NextResponse.json(
      { error: "Each team member must have a unique email address." },
      { status: 400 }
    );
  }

  const settings = await getSettingsMap();
  const feePerParticipant = resolveConfiguredFeePerParticipant(settings);
  const amountDue = calculateFeePerTeam(members.length, feePerParticipant);

  try {
    if (repo.provider === "supabase") {
      const { getSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const adminSb = getSupabaseAdminClient();

      // Check cross-team duplicate emails excluding this team
      const { data: conflicts, error: cErr } = await adminSb
        .from("participants")
        .select("email, team_id")
        .eq("event_id", String(teamSummary.event_id))
        .neq("team_id", String(teamSummary.team_id))
        .in("email", lowerEmails);
      if (cErr) throw cErr;
      if (conflicts && conflicts.length > 0) {
        return NextResponse.json(
          { error: `Email "${conflicts[0].email}" is already registered in another team.` },
          { status: 409 }
        );
      }

      const { error: teamErr } = await adminSb
        .from("teams")
        .update({ name: parsed.data.team_name })
        .eq("id", String(teamSummary.team_id));
      if (teamErr) throw teamErr;

      const { error: delErr } = await adminSb
        .from("participants")
        .delete()
        .eq("team_id", String(teamSummary.team_id));
      if (delErr) throw delErr;

      const { error: insErr } = await adminSb.from("participants").insert(
        members.map((m) => ({
          team_id: String(teamSummary.team_id),
          event_id: String(teamSummary.event_id),
          full_name: m.full_name,
          email: m.email,
          phone: m.phone,
          institution: m.institution,
          department: m.department,
          year_of_study: m.year_of_study,
          role: m.role,
          is_sample: false,
        }))
      );
      if (insErr) throw insErr;

      const { error: regErr } = await adminSb
        .from("registrations")
        .update({ amount_due: amountDue, payment_required: amountDue > 0 })
        .eq("id", String(teamSummary.registration_id));
      if (regErr) throw regErr;
    } else {
      const { getDb, runInTransaction } = await import("@/lib/db/connection");
      const db = getDb();
      runInTransaction(db, () => {
        for (const email of lowerEmails) {
          const dup = db
            .prepare(
              "SELECT id FROM participants WHERE event_id = ? AND team_id != ? AND lower(email) = ? LIMIT 1"
            )
            .get(teamSummary.event_id, teamSummary.team_id, email);
          if (dup) {
            throw new Error(`DUP_EMAIL:${email}`);
          }
        }
        db.prepare("UPDATE teams SET name = ?, updated_at = datetime('now') WHERE id = ?").run(
          parsed.data.team_name,
          teamSummary.team_id
        );
        db.prepare("DELETE FROM participants WHERE team_id = ?").run(teamSummary.team_id);
        const ins = db.prepare(
          `INSERT INTO participants (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        );
        for (const m of members) {
          ins.run(
            teamSummary.team_id,
            teamSummary.event_id,
            m.full_name,
            m.email,
            m.phone,
            m.institution,
            m.department,
            m.year_of_study,
            m.role
          );
        }
        db.prepare(
          "UPDATE registrations SET amount_due = ?, payment_required = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(amountDue, amountDue > 0 ? 1 : 0, teamSummary.registration_id);
      });
    }

    return NextResponse.json({
      ok: true,
      member_count: members.length,
      fee_per_participant: feePerParticipant,
      amount_due: amountDue,
    });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("DUP_EMAIL:")) {
      return NextResponse.json(
        { error: `Email "${err.message.slice(10)}" is already registered in another team.` },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Could not update team details. Please try again." },
      { status: 500 }
    );
  }
}
