import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminPaymentsClient } from "@/components/AdminPaymentsClient";
import { getCurrentAdminForSsr } from "@/lib/admin-ssr";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const admin = await getCurrentAdminForSsr();
  if (!admin) redirect("/login");
  const { tab } = await searchParams;
  const initialTab = tab === "config" ? "config" : "queue";

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <div className="font-code text-[11px] uppercase tracking-[0.2em] text-[#00E5FF]">
            HACKMBITS 2027 · Manual UPI Verification
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Payment Verification
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Visually inspect uploaded Google Pay / UPI payment screenshots, verify team amounts, and approve, reject, or request a re-upload.
          </p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 text-slate-900 ring-1 ring-[#00E5FF]/20 sm:p-5">
          <AdminPaymentsClient
            canReview={["super_admin", "verifier"].includes(admin.role)}
            canEditConfig={admin.role === "super_admin"}
            initialTab={initialTab}
          />
        </div>
      </div>
    </AdminShell>
  );
}
