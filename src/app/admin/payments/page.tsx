import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminPaymentsClient } from "@/components/AdminPaymentsClient";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  return (
    <AdminShell admin={admin}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Payment Verification & OCR
          </h1>
          <p className="text-sm text-slate-600">
            Inspect uploaded receipt screenshots, review OCR match scores and duplicate flags, and manage payment config.
          </p>
        </div>
        <AdminPaymentsClient
          canReview={["super_admin", "verifier"].includes(admin.role)}
          canEditConfig={admin.role === "super_admin"}
        />
      </div>
    </AdminShell>
  );
}
