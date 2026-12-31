import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { getCurrentAdmin } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.role !== "super_admin") redirect("/admin");

  const logs = await getDataLayer().auditLogs.listRecent(100);

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <Link
            href="/admin/settings"
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition hover:text-[#00E5FF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Settings
          </Link>
          <div className="font-code text-[11px] uppercase tracking-[0.2em] text-[#00E5FF]">
            HACKMBITS 2027 · Security Trail
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Audit Logs
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Chronological record of admin sign-ins, settings updates, event edits, and payment reviews.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#00E5FF]/20 bg-white text-slate-900 shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No audit events logged yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {l.created_at}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{l.admin_email || "System / Anon"}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {l.action}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {l.entity_type} {l.entity_id ? `#${l.entity_id}` : ""}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {l.ip_address || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
