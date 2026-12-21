import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getSampleCounts, getTemplateReadinessReport } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const repo = getDataLayer();
  const [
    eventsTotal,
    registrationsTotal,
    teamsTotal,
    participantsTotal,
    pendingPayments,
    verifiedRevenue,
    readiness,
    sampleCounts,
    recentRegistrations,
    pendingQueue,
  ] = await Promise.all([
    repo.events.countAll(),
    repo.registrations.countAllNonCancelled(),
    repo.teams.countAll(),
    repo.participants.countAll(),
    repo.payments.countPendingOrFlagged(),
    repo.payments.sumApprovedAmount(),
    getTemplateReadinessReport(),
    getSampleCounts(),
    repo.registrations.listRecentSummary(6),
    repo.payments.listPendingQueueSummary(6),
  ]);

  return NextResponse.json({
    kpis: {
      eventsTotal,
      registrationsTotal,
      teamsTotal,
      participantsTotal,
      pendingPayments,
      verifiedRevenue,
    },
    readiness,
    sampleCounts,
    recentRegistrations,
    pendingQueue,
  });
}
