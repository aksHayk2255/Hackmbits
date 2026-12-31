import Link from "next/link";
import { redirect } from "next/navigation";
import { CreditCard, ScrollText, Settings, UserCog } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { AdminSettingsClient } from "@/components/AdminSettingsClient";
import { getCurrentAdmin } from "@/lib/auth";
import { getAllSettings } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!["super_admin", "organizer"].includes(admin.role)) redirect("/admin");

  const allSettings = await getAllSettings();
  const settings = allSettings.filter((s) => s.category !== "internal");
  const isSuperAdmin = admin.role === "super_admin";

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <div className="font-code text-[11px] uppercase tracking-[0.2em] text-[#00E5FF]">
            HACKMBITS 2027 · Configuration
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage website, contact, social media, UPI payment configuration, admin users, and audit logs.
          </p>
        </div>

        {/* Settings Hub Navigation */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/admin/settings"
            className="flex items-center gap-3 rounded-xl border border-[#00E5FF]/40 bg-[#0057FF]/20 p-3.5 text-xs font-semibold text-[#00E5FF]"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <div>
              <div>Website &amp; Contact</div>
              <div className="text-[11px] font-normal text-slate-300">Identity, socials &amp; switches</div>
            </div>
          </Link>
          <Link
            href="/admin/payments?tab=config"
            className="nm-glass nm-glass-hover flex items-center gap-3 rounded-xl p-3.5 text-xs font-semibold text-white"
          >
            <CreditCard className="h-4 w-4 shrink-0 text-[#00E5FF]" />
            <div>
              <div>UPI &amp; Payment Config</div>
              <div className="text-[11px] font-normal text-slate-400">UPI ID, QR &amp; instructions</div>
            </div>
          </Link>
          {isSuperAdmin && (
            <>
              <Link
                href="/admin/users"
                className="nm-glass nm-glass-hover flex items-center gap-3 rounded-xl p-3.5 text-xs font-semibold text-white"
              >
                <UserCog className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                <div>
                  <div>Admin Users</div>
                  <div className="text-[11px] font-normal text-slate-400">Roles &amp; access control</div>
                </div>
              </Link>
              <Link
                href="/admin/audit"
                className="nm-glass nm-glass-hover flex items-center gap-3 rounded-xl p-3.5 text-xs font-semibold text-white"
              >
                <ScrollText className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                <div>
                  <div>Audit Logs</div>
                  <div className="text-[11px] font-normal text-slate-400">Security activity trail</div>
                </div>
              </Link>
            </>
          )}
        </div>

        <div className="rounded-2xl bg-slate-50 p-4 text-slate-900 ring-1 ring-[#00E5FF]/20 sm:p-5">
          <AdminSettingsClient
            initialSettings={settings}
            canEdit={isSuperAdmin}
          />
        </div>
      </div>
    </AdminShell>
  );
}
