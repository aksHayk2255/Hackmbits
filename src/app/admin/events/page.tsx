import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminEventsClient } from "@/components/AdminEventsClient";
import { getCurrentAdminForSsr } from "@/lib/admin-ssr";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const admin = await getCurrentAdminForSsr();
  if (!admin) redirect("/login");
  if (!["super_admin", "organizer"].includes(admin.role)) redirect("/admin");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <div className="font-code text-[11px] uppercase tracking-[0.2em] text-[#00E5FF]">
            HACKMBITS 2027 · Content CMS
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Events &amp; Content Manager
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Update event details, tracks, rules, timeline/schedule, prizes, sponsors, FAQs, capacity limits, and registration fees.
          </p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 text-slate-900 ring-1 ring-[#00E5FF]/20 sm:p-5">
          <AdminEventsClient />
        </div>
      </div>
    </AdminShell>
  );
}
