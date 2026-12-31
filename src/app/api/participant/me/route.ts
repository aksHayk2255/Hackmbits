import { NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import {
  calculateFeePerTeam,
  HACKMBITS_DEFAULTS,
  resolveConfiguredFeePerTeam,
} from "@/lib/hackmbits-content";
import { getCurrentParticipant } from "@/lib/participant-auth";
import { getCustomPaymentQrDataUrl } from "@/lib/payment-qr-store";
import { buildUpiUri, generateQrDataUrl, isPlaceholderOrEmpty } from "@/lib/qr";
import {
  getActivePaymentConfig,
  getPublishedAnnouncements,
  getPublishedEvents,
  getSettingsMap,
} from "@/lib/repositories";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const user = await getCurrentParticipant();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const repo = getDataLayer();
  const [settings, events, announcements, teamSummary] = await Promise.all([
    getSettingsMap(),
    getPublishedEvents(),
    getPublishedAnnouncements(10),
    repo.participantAuth.findTeamByLeaderAccount(user.id, user.email),
  ]);

  const feePerTeam = resolveConfiguredFeePerTeam(settings);
  const openEvent =
    events.find((e) => e.registration_open && e.status === "published") || events[0] || null;

  let team = null;
  let members: Array<Record<string, unknown>> = [];
  let submissions: Array<Record<string, unknown>> = [];
  let paymentConfig: Record<string, unknown> | null = null;
  let authoritativeAmountDue = teamSummary?.amount_due ?? 0;

  if (teamSummary) {
    const [teamRec, memberList, subList, cfg, uploadedQr] = await Promise.all([
      repo.teams.findById(teamSummary.team_id),
      repo.participants.listByTeam(teamSummary.team_id),
      repo.payments.listPublicSummaryByRegistration(teamSummary.registration_id),
      getActivePaymentConfig(teamSummary.event_id),
      getCustomPaymentQrDataUrl(),
    ]);

    authoritativeAmountDue = calculateFeePerTeam(memberList.length, feePerTeam);

    team = teamRec
      ? {
          id: teamRec.id,
          team_code: teamRec.team_code,
          name: teamRec.name,
          institution: teamRec.institution,
          track: teamRec.track,
          created_at: teamRec.created_at,
        }
      : null;

    members = memberList.map((m) => ({
      id: m.id,
      full_name: m.full_name,
      email: m.email,
      phone: m.phone,
      institution: m.institution,
      department: m.department,
      year_of_study: m.year_of_study,
      role: m.role,
    }));

    submissions = subList as unknown as Array<Record<string, unknown>>;

    if (cfg || uploadedQr) {
      const payeeName =
        cfg?.upi_payee_name && !isPlaceholderOrEmpty(cfg.upi_payee_name)
          ? cfg.upi_payee_name
          : "IEDC MBITS";
      const upiId =
        cfg?.upi_id && !isPlaceholderOrEmpty(cfg.upi_id) ? cfg.upi_id : "";
      const upiUri = upiId
        ? buildUpiUri({
            upiId,
            payeeName,
            amount: authoritativeAmountDue,
            note: teamSummary.registration_code,
          })
        : "";
      // Always generate dynamic amount-locked QR when a UPI ID is configured.
      // Fall back to an uploaded static QR only if no UPI ID is configured.
      const generatedQr = upiUri ? await generateQrDataUrl(upiUri) : "";
      const qrDataUrl = generatedQr || uploadedQr;
      paymentConfig = {
        upi_id: upiId,
        upi_payee_name: payeeName,
        uses_placeholder_upi: !upiId && !uploadedQr,
        qr_source: generatedQr ? "generated" : uploadedQr ? "uploaded" : "none",
        upi_uri: upiUri,
        qr_data_url: qrDataUrl,
      };
    }
  }

  return NextResponse.json(
    {
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        college: user.college,
        created_at: user.created_at,
      },
      config: {
        eventName: settings.event_name || HACKMBITS_DEFAULTS.eventName,
        editionLabel: HACKMBITS_DEFAULTS.editionLabel,
        dateLabel: settings.event_date || HACKMBITS_DEFAULTS.dateLabel,
        venue: settings.event_venue || HACKMBITS_DEFAULTS.institutionShort,
        eventStartIso: HACKMBITS_DEFAULTS.eventStartIso,
        feePerTeam,
        teamSizeMin: HACKMBITS_DEFAULTS.teamSizeMin,
        teamSizeMax: HACKMBITS_DEFAULTS.teamSizeMax,
        registrationOpen:
          settings.registration_enabled_globally !== "false" &&
          Boolean(openEvent && openEvent.registration_open && openEvent.status === "published"),
        eventId: openEvent?.id ?? null,
      },
      registration: teamSummary
        ? {
            id: teamSummary.registration_id,
            registration_code: teamSummary.registration_code,
            status: teamSummary.status,
            review_status: teamSummary.review_status,
            review_reason: teamSummary.review_reason,
            amount_due: authoritativeAmountDue,
            payment_required: authoritativeAmountDue > 0 || Boolean(teamSummary.payment_required),
          }
        : null,
      team,
      members,
      submissions,
      paymentConfig,
      announcements: announcements.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        priority: a.priority,
        pinned: Boolean(a.pinned),
        created_at: a.created_at,
      })),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
