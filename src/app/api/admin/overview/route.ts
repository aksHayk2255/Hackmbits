import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getSampleCounts, getTemplateReadinessReport } from "@/lib/repositories";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const repo = getDataLayer();
  const [
    eventsTotal,
    liveCounts,
    pendingPayments,
    verifiedRevenue,
    readiness,
    sampleCounts,
    recentRegistrations,
    pendingQueue,
    allRegistrations,
    allPayments,
  ] = await Promise.all([
    repo.events.countAll(),
    repo.registrations.getLiveCounts(),
    repo.payments.countPendingOrFlagged(),
    repo.payments.sumApprovedAmount(),
    getTemplateReadinessReport(),
    getSampleCounts(),
    repo.registrations.listRecentSummary(6),
    repo.payments.listPendingQueueSummary(6),
    repo.registrations.listAdmin({}),
    repo.payments.listAdmin("all"),
  ]);

  const individualRegistrations = allRegistrations.filter(
    (r) => r.status !== "cancelled" && Number(r.member_count) === 1
  ).length;
  const approvedPayments = allPayments.filter(
    (p) => p.verification_status === "approved"
  ).length;
  const rejectedPayments = allPayments.filter(
    (p) => p.verification_status === "rejected"
  ).length;

  return NextResponse.json(
    {
      admin: {
        id: auth.admin.id,
        email: auth.admin.email,
        full_name: auth.admin.full_name,
        role: auth.admin.role,
        active: auth.admin.active,
        created_at: auth.admin.created_at,
        last_login_at: auth.admin.last_login_at,
      },
      kpis: {
        eventsTotal,
        registrationsTotal: liveCounts.activeRegistrations,
        teamsTotal: liveCounts.activeTeams,
        participantsTotal: liveCounts.activeParticipants,
        individualRegistrations,
        pendingPayments,
        approvedPayments,
        rejectedPayments,
        verifiedRevenue,
      },
      readiness,
      sampleCounts,
      recentRegistrations,
      pendingQueue,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
