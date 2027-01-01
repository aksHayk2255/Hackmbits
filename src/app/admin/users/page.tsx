import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { AdminUsersClient } from "@/components/AdminUsersClient";
import { getCurrentAdminForSsr } from "@/lib/admin-ssr";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const admin = await getCurrentAdminForSsr();
  if (!admin) redirect("/login");
  if (admin.role !== "super_admin") redirect("/admin");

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
            HACKMBITS 2027 · Access Control
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Admin Users &amp; RBAC
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage super admins, organizers, and payment verifiers with role-based permissions.
          </p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 text-slate-900 ring-1 ring-[#00E5FF]/20 sm:p-5">
          <AdminUsersClient currentAdminId={admin.id} />
        </div>
      </div>
    </AdminShell>
  );
}
