import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminEventsClient } from "@/components/AdminEventsClient";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!["super_admin", "organizer"].includes(admin.role)) redirect("/admin");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Events Manager
          </h1>
          <p className="text-sm text-slate-600">
            Create and manage events, rules, schedules, prizes, sponsors, capacity limits, and registration fees.
          </p>
        </div>
        <AdminEventsClient />
      </div>
    </AdminShell>
  );
}
