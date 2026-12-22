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
  ] = await Promise.all([
    repo.events.countAll(),
    repo.registrations.getLiveCounts(),
    repo.payments.countPendingOrFlagged(),
    repo.payments.sumApprovedAmount(),
    getTemplateReadinessReport(),
    getSampleCounts(),
    repo.registrations.listRecentSummary(6),
    repo.payments.listPendingQueueSummary(6),
  ]);

  return NextResponse.json(
    {
      kpis: {
        eventsTotal,
        registrationsTotal: liveCounts.activeRegistrations,
        teamsTotal: liveCounts.activeTeams,
        participantsTotal: liveCounts.activeParticipants,
        pendingPayments,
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
