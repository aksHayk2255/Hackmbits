import React from "react";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    draft: { label: "Draft", cls: "bg-slate-100 text-slate-700 border-slate-200" },
    published: { label: "Published", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    closed: { label: "Closed", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    archived: { label: "Archived", cls: "bg-slate-200 text-slate-700 border-slate-300" },
    pending_payment: { label: "Pending Payment", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    payment_submitted: { label: "Payment Submitted", cls: "bg-sky-50 text-sky-700 border-sky-200" },
    verified: { label: "Verified", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    approved: { label: "Payment Approved", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    rejected: { label: "Payment Rejected", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    flagged: { label: "Re-upload Requested", cls: "bg-orange-50 text-orange-800 border-orange-200" },
    pending: { label: "Verification Pending", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    waitlisted: { label: "Waitlisted", cls: "bg-violet-50 text-violet-700 border-violet-200" },
    cancelled: { label: "Cancelled", cls: "bg-slate-100 text-slate-600 border-slate-200" },
    info: { label: "Info", cls: "bg-sky-50 text-sky-700 border-sky-200" },
    important: { label: "Important", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    urgent: { label: "Urgent", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    completed: { label: "Completed", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    failed: { label: "Failed", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    skipped: { label: "Manual Review", cls: "bg-slate-100 text-slate-600 border-slate-200" },
  };
  const info = map[status] || {
    label: status.replace(/_/g, " "),
    cls: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${info.cls}`}
    >
      {info.label}
    </span>
  );
}

export function SampleBadge({ label = "Sample Data" }: { label?: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
      {label}
    </span>
  );
}
