import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminUsersClient } from "@/components/AdminUsersClient";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.role !== "super_admin") redirect("/admin");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Users & RBAC</h1>
          <p className="text-sm text-slate-600">
            Manage super admins, organizers, and payment verifiers with role-based permissions.
          </p>
        </div>
        <AdminUsersClient currentAdminId={admin.id} />
      </div>
    </AdminShell>
  );
}
