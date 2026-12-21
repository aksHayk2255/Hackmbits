import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminAnnouncementsClient } from "@/components/AdminAnnouncementsClient";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminAnnouncementsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!["super_admin", "organizer"].includes(admin.role)) redirect("/admin");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Announcements</h1>
          <p className="text-sm text-slate-600">
            Publish updates, pinned notices, and alerts displayed across the public portal.
          </p>
        </div>
        <AdminAnnouncementsClient />
      </div>
    </AdminShell>
  );
}
