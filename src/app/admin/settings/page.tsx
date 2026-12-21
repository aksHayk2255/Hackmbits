import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminSettingsClient } from "@/components/AdminSettingsClient";
import { getCurrentAdmin } from "@/lib/auth";
import { getAllSettings } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!["super_admin", "organizer"].includes(admin.role)) redirect("/admin");

  const settings = await getAllSettings();

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Site & Template Settings
          </h1>
          <p className="text-sm text-slate-600">
            Update event identity, placeholders, contacts, theme accent, and operational switches without editing source code.
          </p>
        </div>
        <AdminSettingsClient
          initialSettings={settings}
          canEdit={admin.role === "super_admin"}
        />
      </div>
    </AdminShell>
  );
}
