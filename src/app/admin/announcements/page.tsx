import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminAnnouncementsClient } from "@/components/AdminAnnouncementsClient";
import { getCurrentAdminForSsr } from "@/lib/admin-ssr";

export const dynamic = "force-dynamic";

export default async function AdminAnnouncementsPage() {
  const admin = await getCurrentAdminForSsr();
  if (!admin) redirect("/login");
  if (!["super_admin", "organizer"].includes(admin.role)) redirect("/admin");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <div className="font-code text-[11px] uppercase tracking-[0.2em] text-[#00E5FF]">
            HACKMBITS 2027 · Broadcasts
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Announcements
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Publish updates, pinned notices, and alerts shown in the participant dashboard and public portal.
          </p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 text-slate-900 ring-1 ring-[#00E5FF]/20 sm:p-5">
          <AdminAnnouncementsClient />
        </div>
      </div>
    </AdminShell>
  );
}
