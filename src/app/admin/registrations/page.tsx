import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminRegistrationsClient } from "@/components/AdminRegistrationsClient";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminRegistrationsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Registrations & Teams
          </h1>
          <p className="text-sm text-slate-600">
            Search, filter, inspect full team rosters, update statuses, and export formula-safe CSV sheets.
          </p>
        </div>
        <AdminRegistrationsClient
          canExport={["super_admin", "organizer"].includes(admin.role)}
        />
      </div>
    </AdminShell>
  );
}
