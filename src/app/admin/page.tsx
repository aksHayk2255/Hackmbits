import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Users,
  IndianRupee,
  ArrowRight,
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
  ] = await Promise.all([
    repo.registrations.getLiveCounts(),
    repo.payments.countPendingOrFlagged(),
    repo.payments.sumApprovedAmount(),
    getTemplateReadinessReport(),
    repo.registrations.listRecentSummary(6),
    repo.payments.listPendingQueueSummary(6),
  ]);
  const { activeTeams: teamsTotal, activeRegistrations: registrationsTotal, activeParticipants: participantsTotal } = liveCounts;

  return (
    <AdminShell admin={admin}>
      <AdminLiveSync />
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Overview
          </h1>
          <p className="text-sm text-slate-600">
            Manage template configuration, events, registrations, and manual payment verification.
          </p>
        </div>

        {/* Readiness Checklist */}
        <div
          className={`rounded-2xl border p-5 ${
            readiness.isProductionReady
              ? "border-emerald-200 bg-emerald-50/70"
              : "border-amber-200 bg-amber-50/70"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {readiness.isProductionReady ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {readiness.isProductionReady
                    ? "Production Readiness: Ready for Live Event"
                    : "Template Readiness Checklist — Action Needed Before Go-Live"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-700">
                  {readiness.issues.length} unresolved placeholder token(s) ·{" "}
                  {readiness.sampleTotal} sample development record(s) · Dummy payment config:{" "}
                  <strong>{readiness.hasDummyPaymentConfig ? "ACTIVE" : "Off"}</strong>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin/settings"
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                Edit Settings
              </Link>
              <Link
                href="/admin/dev-data"
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                Template & Data
              </Link>
            </div>
          </div>

          {readiness.issues.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {Array.from(new Set(readiness.issues.map((i) => i.token)))
                .slice(0, 12)
                .map((token) => (
                  <code
                    key={token}
                    className="rounded border border-amber-300 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-amber-900"
                  >
                    {token}
                  </code>
                ))}
            </div>
          )}
        </div>

        {/* KPI Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Teams", value: teamsTotal, icon: Users, href: "/admin/registrations" },
            { label: "Registrations", value: registrationsTotal, icon: Users, href: "/admin/registrations" },
            { label: "Participants", value: participantsTotal, icon: Users, href: "/admin/registrations" },
            { label: "Pending Payments", value: pendingPayments, icon: CreditCard, href: "/admin/payments" },
          ].map(({ label, value, icon: Icon, href }) => (
            <Link
              key={label}
              href={href}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>{label}</span>
                <Icon className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">{value}</div>
            </Link>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <IndianRupee className="h-4 w-4 text-emerald-600" />
              Verified Payment Total (includes sample approved payments if any)
            </div>
            <div className="text-xl font-bold text-slate-900">INR {verifiedRevenue}</div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Pending Payment Queue */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Payment Verification Queue</h2>
              <Link
                href="/admin/payments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open queue <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {pendingQueue.length === 0 ? (
                <p className="text-xs text-slate-500">No pending or flagged payments.</p>
              ) : (
                pendingQueue.map((p) => (
                  <Link
                    key={String(p.id)}
                    href="/admin/payments"
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs hover:bg-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <span className="truncate">{String(p.team_name)}</span>
                        {Boolean(p.is_sample) && <SampleBadge label="Sample" />}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {String(p.registration_code)} · Ref: {String(p.transaction_ref)} · INR {String(p.amount_claimed)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <StatusBadge status={String(p.verification_status)} />
                      <div className="mt-1 text-[11px] text-slate-500">
                        OCR: {String(p.ocr_match_score)}/100
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>

          {/* Recent Registrations */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Recent Registrations</h2>
              <Link
                href="/admin/registrations"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {recentRegistrations.length === 0 ? (
                <p className="text-xs text-slate-500">No registrations yet.</p>
              ) : (
                recentRegistrations.map((r) => (
                  <div
                    key={String(r.id)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <span className="truncate">{String(r.team_name)}</span>
                        {Boolean(r.is_sample) && <SampleBadge label="Sample" />}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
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
