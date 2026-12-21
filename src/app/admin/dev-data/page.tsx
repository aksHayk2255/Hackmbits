import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminDevDataClient } from "@/components/AdminDevDataClient";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminDevDataPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.role !== "super_admin") redirect("/admin");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Template Readiness & Sample Data
          </h1>
          <p className="text-sm text-slate-600">
            Audit unresolved placeholders and safely clear development seed records before launching live.
          </p>
        </div>
        <AdminDevDataClient />
      </div>
    </AdminShell>
  );
}
