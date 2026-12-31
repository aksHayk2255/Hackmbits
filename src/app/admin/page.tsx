import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Users,
  IndianRupee,
  ArrowRight,
  ShieldCheck,
  Inbox,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { AdminLiveSync } from "@/components/AdminLiveSync";
import { SampleBadge, StatusBadge } from "@/components/StatusBadge";
import { countAdminUsers, getCurrentAdmin } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getTemplateReadinessReport } from "@/lib/repositories";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminOverviewPage() {
  if ((await countAdminUsers()) === 0) redirect("/admin/setup");
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const repo = getDataLayer();
  const [
    liveCounts,
    pendingPayments,
    verifiedRevenue,
    readiness,
    recentRegistrations,
    pendingQueue,
    allRegistrations,
    allPayments,
  ] = await Promise.all([
    repo.registrations.getLiveCounts(),
    repo.payments.countPendingOrFlagged(),
    repo.payments.sumApprovedAmount(),
    getTemplateReadinessReport(),
    repo.registrations.listRecentSummary(6),
    repo.payments.listPendingQueueSummary(6),
    repo.registrations.listAdmin({}),
    repo.payments.listAdmin("all"),
  ]);

  const {
    activeTeams: teamsTotal,
    activeRegistrations: registrationsTotal,
    activeParticipants: participantsTotal,
  } = liveCounts;

  const individualRegistrations = allRegistrations.filter(
    (r) => r.status !== "cancelled" && Number(r.member_count) === 1
  ).length;
  const approvedPayments = allPayments.filter(
    (p) => p.verification_status === "approved"
  ).length;
  const rejectedPayments = allPayments.filter(
    (p) => p.verification_status === "rejected"
  ).length;

  const uniqueTokens = Array.from(new Set(readiness.issues.map((i) => i.token)));

  return (
    <AdminShell admin={admin}>
      <AdminLiveSync />
      <div className="space-y-6">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Overview
            </h1>
            <p className="mt-0.5 text-sm text-slate-400">
              HACKMBITS 2027 · Live registration &amp; payment snapshot
            </p>
          </div>
          <Link
            href="/admin/payments"
            className="nm-glow-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
          >
            Review Payments
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Compact 1-line Readiness Strip (expandable details, zero clutter) */}
        {!readiness.isProductionReady ? (
          <details className="group rounded-xl border border-amber-400/25 bg-amber-500/5 px-4 py-2.5 text-xs">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-amber-200">
              <span className="inline-flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                {readiness.issues.length} unresolved placeholder token(s)
                {readiness.hasDummyPaymentConfig ? " · Test UPI config active" : ""}
              </span>
              <span className="inline-flex items-center gap-3 text-[11px]">
                <span className="text-slate-400 group-open:hidden">Show details</span>
                <span className="hidden text-slate-400 group-open:inline">Hide details</span>
                <Link
                  href="/admin/settings"
                  className="font-semibold text-[#00E5FF] hover:underline"
                >
                  Configure →
                </Link>
              </span>
            </summary>
            {uniqueTokens.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-amber-400/15 pt-3">
                {uniqueTokens.map((token) => (
                  <code
                    key={token}
                    className="rounded border border-amber-400/25 bg-[#020617]/80 px-2 py-0.5 font-code text-[10px] text-amber-200/90"
                  >
                    {token}
                  </code>
                ))}
              </div>
            )}
          </details>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/5 px-4 py-2.5 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            All event &amp; payment details configured — ready for live registrations.
          </div>
        )}

        {/* Balanced 3×2 KPI Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              label: "Total Teams",
              value: teamsTotal,
              meta: individualRegistrations > 0 ? `${individualRegistrations} solo` : "1–4 members per team",
              icon: Users,
              href: "/admin/registrations",
              accent: "text-[#00E5FF] bg-[#00E5FF]/10 border-[#00E5FF]/20",
            },
            {
              label: "Total Registrations",
              value: registrationsTotal,
              meta: "Active submissions",
              icon: ShieldCheck,
              href: "/admin/registrations",
              accent: "text-sky-400 bg-sky-500/10 border-sky-400/20",
            },
            {
              label: "Total Participants",
              value: participantsTotal,
              meta: "Across all active teams",
              icon: Users,
              href: "/admin/registrations",
              accent: "text-blue-400 bg-blue-500/10 border-blue-400/20",
            },
            {
              label: "Verification Pending",
              value: pendingPayments,
              meta: "Awaiting manual review",
              icon: CreditCard,
              href: "/admin/payments",
              accent: "text-amber-400 bg-amber-500/10 border-amber-400/20",
            },
            {
              label: "Payment Approved",
              value: approvedPayments,
              meta: rejectedPayments > 0 ? `${rejectedPayments} rejected` : "0 rejected",
              icon: CheckCircle2,
              href: "/admin/payments",
              accent: "text-emerald-400 bg-emerald-500/10 border-emerald-400/20",
            },
            {
              label: "Verified Revenue",
              value: `₹${verifiedRevenue}`,
              meta: "₹200 per participant",
              icon: IndianRupee,
              href: "/admin/payments",
              accent: "text-emerald-300 bg-emerald-500/10 border-emerald-400/20",
            },
          ].map(({ label, value, meta, icon: Icon, href, accent }) => (
            <Link
              key={label}
              href={href}
              className="nm-glass nm-glass-hover flex items-start justify-between gap-4 rounded-2xl p-5"
            >
              <div>
                <div className="text-xs font-medium text-slate-400">{label}</div>
                <div className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white">
                  {value}
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500">{meta}</div>
              </div>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${accent}`}>
                <Icon className="h-4.5 w-4.5" />
              </div>
            </Link>
          ))}
        </div>

        {/* Queues */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Payment Verification Queue */}
          <section className="nm-glass rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <h2 className="font-display text-sm font-bold text-white">
                Payment Verification Queue
              </h2>
              <Link
                href="/admin/payments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00E5FF] hover:underline"
              >
                Open queue <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {pendingQueue.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Inbox className="h-6 w-6 text-slate-600" />
                  <p className="mt-2 text-xs text-slate-400">All caught up — no payments awaiting review.</p>
                </div>
              ) : (
                pendingQueue.map((p) => (
                  <Link
                    key={String(p.id)}
                    href="/admin/payments"
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#00E5FF]/15 bg-[#020617]/70 p-3 text-xs transition hover:border-[#00E5FF]/45 hover:bg-[#07193d]/80"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-white">
                        <span className="truncate">{String(p.team_name)}</span>
                        {Boolean(p.is_sample) && <SampleBadge label="Sample" />}
                      </div>
                      <div className="mt-0.5 font-code text-[11px] text-slate-400">
                        {String(p.registration_code)} · ₹{String(p.amount_claimed)}
                      </div>
                    </div>
                    <StatusBadge status={String(p.verification_status)} />
                  </Link>
                ))
              )}
            </div>
          </section>

          {/* Recent Registrations */}
          <section className="nm-glass rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <h2 className="font-display text-sm font-bold text-white">
                Recent Registrations
              </h2>
              <Link
                href="/admin/registrations"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00E5FF] hover:underline"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {recentRegistrations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Users className="h-6 w-6 text-slate-600" />
                  <p className="mt-2 text-xs text-slate-400">No registrations yet.</p>
                </div>
              ) : (
                recentRegistrations.map((r) => (
                  <div
                    key={String(r.id)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#00E5FF]/15 bg-[#020617]/70 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-white">
                        <span className="truncate">{String(r.team_name)}</span>
                        {Boolean(r.is_sample) && <SampleBadge label="Sample" />}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-400">
                        {String(r.registration_code)} · {String(r.event_title)}
                      </div>
                    </div>
                    <StatusBadge status={String(r.status)} />
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
