import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminRegistrationsClient } from "@/components/AdminRegistrationsClient";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminRegistrationsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const canDecide = ["super_admin", "organizer"].includes(admin.role);
  const canDelete = admin.role === "super_admin";

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Registrations
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review participant rosters and approve or decline registrations independently of payment verification.
            </p>
          </div>
          {!canDecide && (
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
              Read-only view (Verifier role)
            </div>
          )}
        </div>

        <AdminRegistrationsClient canDecide={canDecide} canDelete={canDelete} />
      </div>
    </AdminShell>
  );
}
