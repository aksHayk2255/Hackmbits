"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Upload,
  Loader2,
  Save,
  Users,
  Mail,
  Phone,
  Calendar,
  Trash2,
  QrCode,
} from "lucide-react";
import { SampleBadge } from "./StatusBadge";

interface TeamMemberView {
  id: string | number;
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  department: string;
  role: "leader" | "member";
}

interface PaymentSubmissionView {
  id: string | number;
  registration_id: string | number;
  registration_code: string;
  expected_amount: number;
  event_title: string;
  team_name: string;
  team_code: string;
  leader_name: string | null;
  leader_email: string | null;
  leader_phone?: string | null;
  member_count?: number;
  members?: TeamMemberView[];
  method: string;
  transaction_ref: string;
  amount_claimed: number;
  payer_name: string;
  paid_at_label: string;
  has_screenshot: boolean;
  screenshot_sha256: string;
  verification_status: string;
  admin_notes: string;
  reviewer_name: string | null;
  reviewed_at: string | null;
  is_sample: boolean;
  created_at: string;
}

interface SimpleUpiConfig {
  id?: string | number;
  upi_id: string;
  upi_payee_name: string;
  uploaded_qr_data_url: string;
  generated_qr_data_url: string;
  qr_data_url: string;
  qr_source: "uploaded" | "generated" | "none";
}

function ManualStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    pending: { label: "Verification Pending", cls: "border-amber-300 bg-amber-50 text-amber-800" },
    approved: { label: "Payment Approved", cls: "border-emerald-300 bg-emerald-50 text-emerald-800" },
    rejected: { label: "Payment Rejected", cls: "border-rose-300 bg-rose-50 text-rose-800" },
    flagged: { label: "Re-upload Requested", cls: "border-orange-300 bg-orange-50 text-orange-800" },
  };
  const info = map[status] || { label: status, cls: "border-slate-300 bg-slate-100 text-slate-700" };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${info.cls}`}>
      {info.label}
    </span>
  );
}

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminPaymentsClient({
  canReview,
  canEditConfig,
  initialTab = "queue",
}: {
  canReview: boolean;
  canEditConfig: boolean;
  initialTab?: "queue" | "config";
}) {
  const [tab, setTab] = useState<"queue" | "config">(initialTab);
  const [filter, setFilter] = useState("all");
  const [submissions, setSubmissions] = useState<PaymentSubmissionView[]>([]);
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string>("");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [upiConfig, setUpiConfig] = useState<SimpleUpiConfig>({
    upi_id: "",
    upi_payee_name: "IEDC MBITS",
    uploaded_qr_data_url: "",
    generated_qr_data_url: "",
    qr_data_url: "",
    qr_source: "none",
  });
  const [qrFile, setQrFile] = useState<File | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/payments?status=${filter}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        const list = (data.submissions || []) as PaymentSubmissionView[];
        setSubmissions(list);
        if (list.length > 0 && !list.some((x) => String(x.id) === String(selectedId))) {
          setSelectedId(list[0].id);
          setNotes(list[0].admin_notes || "");
        }
      }
    } finally {
      setLoading(false);
    }
  }, [filter, selectedId]);

  const loadConfigs = useCallback(async () => {
    const res = await fetch("/api/admin/payment-configs", { cache: "no-store" });
    const data = await res.json();
    if (res.ok && data.config) {
      setUpiConfig(data.config as SimpleUpiConfig);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (tab === "config") loadConfigs();
  }, [tab, loadConfigs]);

  const selected = submissions.find((s) => String(s.id) === String(selectedId)) ?? null;

  const handleSelect = (s: PaymentSubmissionView) => {
    setSelectedId(s.id);
    setNotes(s.admin_notes || "");
    setToast(null);
  };

  const handleReview = async (status: "approved" | "rejected" | "flagged") => {
    if (!selected) return;
    if ((status === "rejected" || status === "flagged") && !notes.trim()) {
      setToast({
        type: "err",
        text:
          status === "flagged"
            ? "Please enter a reason explaining why a re-upload is requested."
            : "Please enter a rejection reason in Admin Notes before rejecting.",
      });
      return;
    }
    setBusyAction(status);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/payments/${selected.id}/review`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verification_status: status, admin_notes: notes.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "Failed to update payment status." });
        return;
      }
      const label =
        status === "approved"
          ? "Payment Approved"
          : status === "rejected"
          ? "Payment Rejected"
          : "Re-upload Requested";
      setToast({ type: "ok", text: `Updated: ${label}.` });
      await loadQueue();
    } finally {
      setBusyAction("");
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("config");
    setToast(null);
    try {
      const res = await fetch("/api/admin/payment-configs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: upiConfig.id,
          upi_id: upiConfig.upi_id.trim(),
          upi_payee_name: upiConfig.upi_payee_name.trim() || "IEDC MBITS",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "Could not save UPI configuration." });
        return;
      }

      if (qrFile) {
        const fd = new FormData();
        fd.set("qr_image", qrFile);
        const qrRes = await fetch("/api/admin/payment-configs/qr", {
          method: "POST",
          body: fd,
        });
        const qrData = await qrRes.json();
        if (!qrRes.ok) {
          setToast({ type: "err", text: qrData.error || "UPI ID saved, but QR upload failed." });
          await loadConfigs();
          return;
        }
        setQrFile(null);
      }

      setToast({ type: "ok", text: "Google Pay / UPI configuration saved." });
      await loadConfigs();
    } finally {
      setBusyAction("");
    }
  };

  const handleRemoveUploadedQr = async () => {
    setBusyAction("remove_qr");
    setToast(null);
    try {
      const res = await fetch("/api/admin/payment-configs/qr", { method: "DELETE" });
      if (!res.ok) {
        setToast({ type: "err", text: "Could not remove uploaded QR image." });
        return;
      }
      setQrFile(null);
      setToast({ type: "ok", text: "Uploaded QR removed — using auto-generated QR from UPI ID." });
      await loadConfigs();
    } finally {
      setBusyAction("");
    }
  };

  const filterButtons = [
    ["all", "All"],
    ["pending", "Verification Pending"],
    ["flagged", "Re-upload Requested"],
    ["approved", "Payment Approved"],
    ["rejected", "Payment Rejected"],
  ] as const;

  // All submissions for the selected registration (shows full history to admin)
  const historyForTeam = selected
    ? submissions.filter(
        (s) => String(s.registration_id) === String(selected.registration_id)
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("queue")}
          className={`rounded-lg px-4 py-2 text-xs font-semibold ${
            tab === "queue"
              ? "bg-indigo-600 text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          Submitted Payments ({submissions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("config")}
          className={`rounded-lg px-4 py-2 text-xs font-semibold ${
            tab === "config"
              ? "bg-indigo-600 text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          Payment Configuration &amp; QR
        </button>
      </div>

      {toast && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {toast.text}
        </div>
      )}

      {tab === "queue" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {filterButtons.map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setFilter(val);
                  setSelectedId(null);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  filter === val
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading submitted payments...
            </div>
          ) : submissions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
              No payment submissions match this filter.
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Submissions List */}
              <div className="space-y-2.5 lg:col-span-4">
                {submissions.map((s) => (
                  <button
                    key={String(s.id)}
                    type="button"
                    onClick={() => handleSelect(s)}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      String(selectedId) === String(s.id)
                        ? "border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500/30"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-slate-900">
                        {s.team_name}
                      </span>
                      <ManualStatusBadge status={s.verification_status} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <code className="font-mono">{s.registration_code}</code>
                      <span>· {s.member_count ?? 0} participant(s)</span>
                      <span>· ₹{s.expected_amount}</span>
                      {s.is_sample && <SampleBadge label="Sample" />}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">{s.leader_name || s.leader_email || "—"}</span>
                      <span className="shrink-0">{formatDateTime(s.created_at)}</span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Manual Review Inspector */}
              {selected && (
                <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900">
                          {selected.team_name}
                        </h2>
                        <ManualStatusBadge status={selected.verification_status} />
                        {selected.is_sample && <SampleBadge label="Sample Receipt" />}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Code: <code className="font-mono font-semibold">{selected.registration_code}</code> ·{" "}
                        {selected.event_title}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-100 px-3 py-2 text-right text-xs">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Expected Amount</div>
                      <div className="text-lg font-extrabold text-slate-900">₹{selected.expected_amount}</div>
                    </div>
                  </div>

                  {/* Team Leader & Summary */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-slate-500">Team Leader</div>
                      <div className="mt-1 font-semibold text-slate-900">{selected.leader_name || "—"}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center gap-1 text-slate-500">
                        <Mail className="h-3 w-3" /> Email
                      </div>
                      <div className="mt-1 truncate font-medium text-slate-900">{selected.leader_email || "—"}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center gap-1 text-slate-500">
                        <Phone className="h-3 w-3" /> Phone
                      </div>
                      <div className="mt-1 font-mono font-medium text-slate-900">{selected.leader_phone || "—"}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center gap-1 text-slate-500">
                        <Users className="h-3 w-3" /> Participants
                      </div>
                      <div className="mt-1 font-semibold text-slate-900">
                        {selected.member_count ?? (selected.members?.length || 0)}
                      </div>
                    </div>
                  </div>

                  {/* Screenshot & Payment Info */}
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-700">
                        Uploaded Payment Screenshot (Private)
                      </div>
                      {selected.has_screenshot ? (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                          <a
                            href={`/api/admin/payments/${selected.id}/screenshot`}
                            target="_blank"
                            rel="noreferrer"
                            className="block"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/admin/payments/${selected.id}/screenshot`}
                              alt={`Payment screenshot for ${selected.team_name}`}
                              className="mx-auto max-h-96 rounded object-contain"
                            />
                          </a>
                          <div className="mt-2 text-center text-[11px] text-slate-500">
                            Click image to open full size in a new tab.
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
                          No screenshot uploaded.
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="rounded-xl border border-slate-200 p-3.5">
                        <div className="font-semibold text-slate-800">Submission Details</div>
                        <dl className="mt-2 space-y-1.5">
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Expected Fee</dt>
                            <dd className="font-semibold">₹{selected.expected_amount}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Submitted Amount</dt>
                            <dd className="font-semibold">₹{selected.amount_claimed}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Reference ID</dt>
                            <dd className="font-mono font-semibold">{selected.transaction_ref}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Payer Name</dt>
                            <dd>{selected.payer_name || "—"}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="flex items-center gap-1 text-slate-500">
                              <Calendar className="h-3 w-3" /> Submitted On
                            </dt>
                            <dd>{formatDateTime(selected.created_at)}</dd>
                          </div>
                          {selected.reviewed_at && (
                            <div className="flex justify-between gap-2 border-t border-slate-100 pt-1.5">
                              <dt className="text-slate-500">Last Reviewed</dt>
                              <dd className="text-right">
                                {selected.reviewer_name || "Admin"} · {formatDateTime(selected.reviewed_at)}
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>

                      {/* Team Member Details */}
                      {selected.members && selected.members.length > 0 && (
                        <div className="rounded-xl border border-slate-200 p-3.5">
                          <div className="font-semibold text-slate-800">
                            Team Members ({selected.members.length})
                          </div>
                          <ul className="mt-2 divide-y divide-slate-100">
                            {selected.members.map((m) => (
                              <li key={String(m.id)} className="py-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900">{m.full_name}</span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                                    {m.role}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {m.email} · {m.phone || "—"}
                                  {m.department ? ` · ${m.department}` : ""}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {historyForTeam.length > 1 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                          <div className="font-semibold text-slate-800">
                            Submission History ({historyForTeam.length})
                          </div>
                          <ul className="mt-2 space-y-1.5 text-[11px]">
                            {historyForTeam.map((h) => (
                              <li key={String(h.id)} className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSelect(h)}
                                  className="font-mono text-indigo-600 hover:underline"
                                >
                                  {formatDateTime(h.created_at)}
                                </button>
                                <ManualStatusBadge status={h.verification_status} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Manual Review Controls */}
                  {canReview && (
                    <div className="space-y-3 border-t border-slate-100 pt-4">
                      <div>
                        <label
                          htmlFor="admin-payment-notes"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Admin Notes / Reason (Required for Reject or Request Re-upload)
                        </label>
                        <textarea
                          id="admin-payment-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Enter verification note, rejection reason, or re-upload instructions (visible to the team leader)."
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleReview("approved")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                        >
                          {busyAction === "approved" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                          Approve Payment
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleReview("flagged")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-400 disabled:opacity-60"
                        >
                          {busyAction === "flagged" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Upload className="h-4 w-4" />
                          )}
                          Request Re-upload
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleReview("rejected")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                        >
                          {busyAction === "rejected" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <XCircle className="h-4 w-4" />
                          )}
                          Reject Payment
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSaveConfig}
            className="space-y-5 rounded-2xl border border-[#00E5FF]/25 bg-[#04122E] p-6 text-slate-100 shadow-lg lg:col-span-2"
          >
            <div>
              <div className="font-code text-[10px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
                Google Pay / UPI Only
              </div>
              <h2 className="mt-1 font-display text-lg font-bold text-white">
                Payment Configuration
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Enter your official UPI ID to auto-generate a QR code, or upload your official Google Pay QR image.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="upi-id-input"
                  className="block text-xs font-semibold text-slate-200"
                >
                  UPI ID *
                </label>
                <input
                  id="upi-id-input"
                  type="text"
                  required
                  disabled={!canEditConfig}
                  value={upiConfig.upi_id}
                  onChange={(e) => setUpiConfig((p) => ({ ...p, upi_id: e.target.value }))}
                  placeholder="e.g. iedcmbits@okaxis"
                  className="mt-1.5 w-full rounded-xl border border-[#00E5FF]/25 bg-[#020617] px-3.5 py-2.5 font-code text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="upi-payee-input"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Payee Name <span className="font-normal text-slate-400">(optional, default: IEDC MBITS)</span>
                </label>
                <input
                  id="upi-payee-input"
                  type="text"
                  disabled={!canEditConfig}
                  value={upiConfig.upi_payee_name}
                  onChange={(e) => setUpiConfig((p) => ({ ...p, upi_payee_name: e.target.value }))}
                  placeholder="IEDC MBITS"
                  className="mt-1.5 w-full rounded-xl border border-[#00E5FF]/25 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  Upload UPI QR Code Image <span className="font-normal text-slate-400">(optional · PNG, JPG, or WEBP · max 2 MB)</span>
                </label>
                <label
                  className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#00E5FF]/35 bg-[#020617]/80 p-5 text-center text-xs text-slate-300 transition hover:border-[#00E5FF] ${
                    !canEditConfig ? "pointer-events-none opacity-60" : ""
                  }`}
                >
                  <Upload className="mb-2 h-5 w-5 text-[#00E5FF]" />
                  <span className="font-medium text-white">
                    {qrFile
                      ? `Selected: ${qrFile.name} (click Save to upload)`
                      : upiConfig.uploaded_qr_data_url
                      ? "Click to replace official Google Pay QR image"
                      : "Click to upload official Google Pay QR image"}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-400">
                    If uploaded, participants will see this exact QR image instead of the auto-generated QR.
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!canEditConfig}
                    onChange={(e) => setQrFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>

                {canEditConfig && upiConfig.uploaded_qr_data_url && (
                  <button
                    type="button"
                    disabled={busyAction === "remove_qr"}
                    onClick={handleRemoveUploadedQr}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove uploaded QR &amp; use auto-generated QR
                  </button>
                )}
              </div>
            </div>

            {canEditConfig ? (
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={busyAction === "config"}
                  className="nm-glow-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"
                >
                  {busyAction === "config" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Configuration
                </button>
              </div>
            ) : (
              <p className="text-xs text-amber-300">
                Only <strong>super_admin</strong> accounts can edit payment configuration.
              </p>
            )}
          </form>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#00E5FF]/25 bg-[#04122E] p-6 text-center text-white shadow-lg">
            <div className="font-code text-[10px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
              Participant Preview
            </div>
            <h3 className="mt-1 font-display text-sm font-bold text-white">
              {upiConfig.qr_source === "uploaded"
                ? "Uploaded Official GPay QR"
                : upiConfig.qr_source === "generated"
                ? "Auto-Generated UPI QR"
                : "No QR Configured"}
            </h3>
            {upiConfig.qr_data_url ? (
              <div className="mt-4 rounded-xl bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={upiConfig.qr_data_url}
                  alt="Google Pay / UPI QR Preview"
                  className="h-44 w-44 object-contain"
                />
              </div>
            ) : (
              <div className="mt-4 flex h-44 w-44 flex-col items-center justify-center rounded-xl border border-dashed border-[#00E5FF]/30 bg-[#020617] text-slate-400">
                <QrCode className="h-8 w-8 text-[#00E5FF]/60" />
                <span className="mt-2 px-3 text-[11px]">Enter a UPI ID or upload a QR image</span>
              </div>
            )}
            {upiConfig.upi_id && (
              <code className="mt-3 rounded-lg border border-[#00E5FF]/20 bg-[#020617] px-3 py-1 font-code text-xs text-[#00E5FF]">
                {upiConfig.upi_id}
              </code>
            )}
            <p className="mt-1.5 text-[11px] text-slate-400">
              {upiConfig.upi_payee_name || "IEDC MBITS"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
