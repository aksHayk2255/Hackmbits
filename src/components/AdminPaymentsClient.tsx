"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Flag,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Eye,
  Save,
} from "lucide-react";
import { SampleBadge, StatusBadge } from "./StatusBadge";
import type { OcrFlag } from "@/lib/types";

interface PaymentSubmissionView {
  id: number;
  registration_id: number;
  registration_code: string;
  expected_amount: number;
  event_title: string;
  team_name: string;
  team_code: string;
  leader_name: string;
  leader_email: string;
  method: string;
  transaction_ref: string;
  amount_claimed: number;
  payer_name: string;
  paid_at_label: string;
  has_screenshot: boolean;
  screenshot_sha256: string;
  ocr_status: string;
  ocr_raw_text: string;
  ocr_extracted_ref: string;
  ocr_extracted_amount: number | null;
  ocr_extracted_upi: string;
  ocr_extracted_date: string;
  ocr_confidence: number;
  ocr_match_score: number;
  ocr_flags: OcrFlag[];
  verification_status: string;
  admin_notes: string;
  reviewer_name: string | null;
  reviewed_at: string | null;
  is_sample: boolean;
  created_at: string;
}

interface PaymentConfigView {
  id: number;
  label: string;
  upi_id: string;
  upi_payee_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_name: string;
  instructions: string;
  is_dummy: boolean;
  active: boolean;
  qr_data_url: string;
}

export function AdminPaymentsClient({
  canReview,
  canEditConfig,
}: {
  canReview: boolean;
  canEditConfig: boolean;
}) {
  const [tab, setTab] = useState<"queue" | "config">("queue");
  const [filter, setFilter] = useState("all");
  const [submissions, setSubmissions] = useState<PaymentSubmissionView[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string>("");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [configs, setConfigs] = useState<PaymentConfigView[]>([]);
  const [configDraft, setConfigDraft] = useState<Partial<PaymentConfigView> | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/payments?status=${filter}`);
      const data = await res.json();
      if (res.ok) {
        setSubmissions(data.submissions);
        if (data.submissions.length > 0 && !selectedId) {
          setSelectedId(data.submissions[0].id);
          setNotes(data.submissions[0].admin_notes || "");
        }
      }
    } finally {
      setLoading(false);
    }
  }, [filter, selectedId]);

  const loadConfigs = useCallback(async () => {
    const res = await fetch("/api/admin/payment-configs");
    const data = await res.json();
    if (res.ok) {
      setConfigs(data.configs);
      if (data.configs[0]) {
        setConfigDraft(data.configs[0]);
      }
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (tab === "config") loadConfigs();
  }, [tab, loadConfigs]);

  const selected = submissions.find((s) => s.id === selectedId) ?? null;

  const handleSelect = (s: PaymentSubmissionView) => {
    setSelectedId(s.id);
    setNotes(s.admin_notes || "");
    setShowRawOcr(false);
    setToast(null);
  };

  const handleRerunOcr = async () => {
    if (!selected) return;
    setBusyAction("ocr");
    setToast(null);
    try {
      const res = await fetch(`/api/admin/payments/${selected.id}/ocr`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "OCR failed." });
        return;
      }
      setToast({
        type: "ok",
        text: `OCR finished (${data.ocr_status}) — match score ${data.ocr_match_score}/100.`,
      });
      await loadQueue();
    } finally {
      setBusyAction("");
    }
  };

  const handleReview = async (status: "approved" | "rejected" | "flagged") => {
    if (!selected) return;
    if (status === "rejected" && !notes.trim()) {
      setToast({ type: "err", text: "Enter a rejection reason in Admin Notes first." });
      return;
    }
    setBusyAction(status);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/payments/${selected.id}/review`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verification_status: status, admin_notes: notes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "Failed to update verification status." });
        return;
      }
      setToast({ type: "ok", text: `Payment marked as ${status}.` });
      await loadQueue();
    } finally {
      setBusyAction("");
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDraft) return;
    setBusyAction("config");
    setToast(null);
    try {
      const res = await fetch("/api/admin/payment-configs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: configDraft.id,
          label: configDraft.label || "",
          upi_id: configDraft.upi_id || "",
          upi_payee_name: configDraft.upi_payee_name || "",
          bank_account_name: configDraft.bank_account_name || "",
          bank_account_number: configDraft.bank_account_number || "",
          bank_ifsc: configDraft.bank_ifsc || "",
          bank_name: configDraft.bank_name || "",
          instructions: configDraft.instructions || "",
          is_dummy: Boolean(configDraft.is_dummy),
          active: Boolean(configDraft.active),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "Could not save payment configuration." });
        return;
      }
      setToast({ type: "ok", text: "Payment configuration saved and QR preview refreshed." });
      await loadConfigs();
    } finally {
      setBusyAction("");
    }
  };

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
          Verification Queue ({submissions.length})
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
          Payment Configuration & QR
        </button>
      </div>

      {toast && (
        <div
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
            {["all", "flagged", "pending", "approved", "rejected"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setFilter(st);
                  setSelectedId(null);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
                  filter === st
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading submissions...
            </div>
          ) : submissions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
              No payment submissions match this filter.
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* List */}
              <div className="space-y-2.5 lg:col-span-4">
                {submissions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelect(s)}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      selectedId === s.id
                        ? "border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500/30"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-slate-900">
                        {s.team_name}
                      </span>
                      <StatusBadge status={s.verification_status} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <code className="font-mono">{s.registration_code}</code>
                      <span>· INR {s.amount_claimed}</span>
                      {s.is_sample && <SampleBadge label="Sample" />}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-mono text-slate-600">Ref: {s.transaction_ref}</span>
                      <span
                        className={`font-semibold ${
                          s.ocr_match_score >= 70
                            ? "text-emerald-700"
                            : s.ocr_match_score >= 40
                            ? "text-amber-700"
                            : "text-rose-700"
                        }`}
                      >
                        Score {s.ocr_match_score}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Inspector */}
              {selected && (
                <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900">
                          {selected.team_name}
                        </h2>
                        <StatusBadge status={selected.verification_status} />
                        {selected.is_sample && <SampleBadge label="Sample Receipt" />}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {selected.event_title} · Code:{" "}
                        <code className="font-mono font-semibold">{selected.registration_code}</code>{" "}
                        · Leader: {selected.leader_email}
                      </p>
                    </div>
                    {canReview && selected.has_screenshot && (
                      <button
                        type="button"
                        disabled={busyAction === "ocr"}
                        onClick={handleRerunOcr}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                      >
                        {busyAction === "ocr" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        Re-run OCR
                      </button>
                    )}
                  </div>

                  {/* Screenshot & Side-by-side comparison */}
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-700">
                        Uploaded Screenshot (Private)
                      </div>
                      {selected.has_screenshot ? (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/admin/payments/${selected.id}/screenshot`}
                            alt={`Receipt for ${selected.registration_code}`}
                            className="mx-auto max-h-80 rounded object-contain"
                          />
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
                          No screenshot uploaded.
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <div className="font-semibold text-slate-800">Match Score</div>
                        <div className="mt-2 flex items-center gap-3">
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full ${
                                selected.ocr_match_score >= 70
                                  ? "bg-emerald-500"
                                  : selected.ocr_match_score >= 40
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                              }`}
                              style={{ width: `${selected.ocr_match_score}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-900">
                            {selected.ocr_match_score}/100
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 p-3.5">
                        <div className="font-semibold text-slate-800">Claimed vs OCR Extracted</div>
                        <dl className="mt-2 space-y-1.5">
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Expected Fee</dt>
                            <dd className="font-semibold">INR {selected.expected_amount}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Claimed Amount</dt>
                            <dd className="font-semibold">INR {selected.amount_claimed}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">OCR Amount</dt>
                            <dd className="font-semibold">
                              {selected.ocr_extracted_amount !== null
                                ? `INR ${selected.ocr_extracted_amount}`
                                : "—"}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Claimed Ref / UTR</dt>
                            <dd className="font-mono font-semibold">{selected.transaction_ref}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">OCR Ref / UTR</dt>
                            <dd className="font-mono font-semibold">
                              {selected.ocr_extracted_ref || "—"}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">OCR UPI ID</dt>
                            <dd className="font-mono">{selected.ocr_extracted_upi || "—"}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">OCR Confidence</dt>
                            <dd>{Math.round(selected.ocr_confidence)}%</dd>
                          </div>
                        </dl>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowRawOcr((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {showRawOcr ? "Hide Raw OCR Text" : "Show Raw OCR Text"}
                      </button>
                      {showRawOcr && (
                        <pre className="max-h-36 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                          {selected.ocr_raw_text || "(empty)"}
                        </pre>
                      )}
                    </div>
                  </div>

                  {/* Flags */}
                  {selected.ocr_flags.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">Automated Checks & Risk Flags</div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {selected.ocr_flags.map((f, idx) => (
                          <div
                            key={idx}
                            className={`rounded-lg border px-3 py-2 text-xs ${
                              f.severity === "ok"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : f.severity === "error"
                                ? "border-rose-200 bg-rose-50 text-rose-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            <div className="font-semibold">{f.code}</div>
                            <div className="text-[11px]">{f.message}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Review Controls */}
                  {canReview && (
                    <div className="space-y-3 border-t border-slate-100 pt-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Reviewer Notes / Rejection Reason
                        </label>
                        <textarea
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Add verification notes or reason for rejection (visible to participant when rejected)."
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
                          <CheckCircle2 className="h-4 w-4" />
                          Approve & Verify Registration
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleReview("flagged")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-400 disabled:opacity-60"
                        >
                          <Flag className="h-4 w-4" />
                          Flag for Review
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleReview("rejected")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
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
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2"
          >
            <h2 className="text-lg font-bold text-slate-900">Payment Configuration</h2>
            {configDraft?.is_dummy && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Marked as <strong>Dummy / Development Configuration</strong>. Turn off only after entering verified official UPI/bank credentials.
                </span>
              </div>
            )}
            {configDraft && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Config Label</label>
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={configDraft.label || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, label: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">UPI ID</label>
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={configDraft.upi_id || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, upi_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">UPI Payee Name</label>
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={configDraft.upi_payee_name || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, upi_payee_name: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Bank Account Name</label>
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={configDraft.bank_account_name || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, bank_account_name: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Account Number</label>
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={configDraft.bank_account_number || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, bank_account_number: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">IFSC Code</label>
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={configDraft.bank_ifsc || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, bank_ifsc: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Bank Name</label>
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={configDraft.bank_name || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, bank_name: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Payment Instructions</label>
                  <textarea
                    rows={3}
                    disabled={!canEditConfig}
                    value={configDraft.instructions || ""}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, instructions: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="is_dummy"
                    type="checkbox"
                    disabled={!canEditConfig}
                    checked={Boolean(configDraft.is_dummy)}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, is_dummy: e.target.checked }))}
                  />
                  <label htmlFor="is_dummy" className="text-xs font-medium text-slate-700">
                    Mark as Dummy / Test Config
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="is_active"
                    type="checkbox"
                    disabled={!canEditConfig}
                    checked={Boolean(configDraft.active)}
                    onChange={(e) => setConfigDraft((p) => ({ ...p, active: e.target.checked }))}
                  />
                  <label htmlFor="is_active" className="text-xs font-medium text-slate-700">
                    Active Config
                  </label>
                </div>
              </div>
            )}

            {canEditConfig ? (
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={busyAction === "config"}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {busyAction === "config" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Payment Config
                </button>
              </div>
            ) : (
              <p className="text-xs text-amber-700">
                Only <strong>super_admin</strong> accounts can edit payment configuration.
              </p>
            )}
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">Generated UPI QR Preview</h3>
            {configs[0]?.qr_data_url ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={configs[0].qr_data_url}
                  alt="UPI QR Preview"
                  className="mx-auto mt-4 h-48 w-48 rounded-lg border border-slate-200 p-2"
                />
                <p className="mt-3 text-xs text-slate-500">
                  Generated live from your active UPI ID and payee name.
                </p>
              </>
            ) : (
              <p className="mt-4 text-xs text-slate-500">No active payment config.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
