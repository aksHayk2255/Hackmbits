import Link from "next/link";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { AdminRegistrationsClient } from "@/components/AdminRegistrationsClient";
import { getCurrentAdminForSsr } from "@/lib/admin-ssr";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminRegistrationsPage() {
  const admin = await getCurrentAdminForSsr();
  if (!admin) redirect("/login");

  const canDecide = ["super_admin", "organizer"].includes(admin.role);
  const canDelete = admin.role === "super_admin";

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-code text-[11px] uppercase tracking-[0.2em] text-[#00E5FF]">
              HACKMBITS 2027 · Teams &amp; Roster
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
              Registrations
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Review participant rosters and approve or decline registrations independently of payment verification.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canDecide && (
              <Link
                href="/api/admin/registrations/export"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#04122E] px-3.5 py-2 text-xs font-semibold text-[#00E5FF] transition hover:border-[#00E5FF] hover:bg-[#07193d]"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Link>
            )}
            {!canDecide && (
              <div className="rounded-xl border border-[#00E5FF]/20 bg-[#04122E] px-3 py-1.5 text-xs font-medium text-slate-300">
                Read-only view (Verifier role)
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 p-4 text-slate-900 ring-1 ring-[#00E5FF]/20 sm:p-5">
          <AdminRegistrationsClient canDecide={canDecide} canDelete={canDelete} />
        </div>
      </div>
    </AdminShell>
  );
}
