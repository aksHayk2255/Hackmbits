"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  Search,
  Loader2,
  Users,
  Mail,
  Phone,
  Building2,
  GraduationCap,
  Calendar,
  ShieldAlert,
  X,
  CreditCard,
  Clock,
  AlertTriangle,
  Trash2,
} from "lucide-react";

type ReviewStatus = "pending" | "approved" | "declined";

interface ParticipantMember {
  id: string | number;
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  department: string;
  year_of_study: string;
  role: "leader" | "member";
}

interface RegistrationRow {
  id: string | number;
  registration_code: string;
  event_title: string;
  team_code: string;
  team_name: string;
  institution: string;
  track: string;
  status: string;
  review_status: ReviewStatus;
  review_reason: string;
  review_decided_by_name: string | null;
  review_decided_at: string | null;
  review_schema_ready?: boolean;
  amount_due: number;
  payment_required: number;
  leader_name: string | null;
  leader_email: string | null;
  leader_phone: string | null;
  latest_payment_status: string | null;
  member_count: number;
  is_sample: number;
  created_at: string;
  members: ParticipantMember[];
}

function formatDate(raw: string | null | undefined): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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

function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Approved
      </span>
    );
  }
  if (status === "declined") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Declined
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Pending review
    </span>
  );
}

function PaymentBadge({ row }: { row: RegistrationRow }) {
  if (!row.payment_required && row.amount_due <= 0) {
    return (
      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
        Not required
      </span>
    );
  }
  const st = row.latest_payment_status || row.status;
  if (st === "approved" || st === "verified") {
    return (
      <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
        Paid / Verified
      </span>
    );
  }
  if (st === "rejected") {
    return (
      <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
        Payment rejected
      </span>
    );
  }
  if (st === "flagged") {
    return (
      <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
        Flagged
      </span>
    );
  }
  if (st === "pending" || st === "payment_submitted") {
    return (
      <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
        Submitted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
      Pending payment
    </span>
  );
}

export function AdminRegistrationsClient({
  canDecide,
  canDelete = false,
}: {
  canDecide: boolean;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<RegistrationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [reviewFilter, setReviewFilter] = useState<"all" | ReviewStatus>("all");
  const [paymentFilter, setPaymentFilter] = useState<
    "all" | "pending" | "approved" | "rejected" | "flagged"
  >("all");
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [confirmingDecline, setConfirmingDecline] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (reviewFilter !== "all") qs.set("review_status", reviewFilter);
        if (search.trim()) qs.set("q", search.trim());
        const res = await fetch(`/api/admin/registrations?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok) setRows(data.registrations || []);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [reviewFilter, search]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  // Keep registrations synchronized live with Supabase (including direct DB deletions)
  useEffect(() => {
    const syncNow = () => {
      if (
        document.visibilityState === "visible" &&
        !submitting &&
        !confirmingDecline &&
        !confirmingDelete
      ) {
        load(true);
      }
    };
    window.addEventListener("focus", syncNow);
    document.addEventListener("visibilitychange", syncNow);
    const timer = window.setInterval(syncNow, 10_000);
    return () => {
      window.removeEventListener("focus", syncNow);
      document.removeEventListener("visibilitychange", syncNow);
      window.clearInterval(timer);
    };
  }, [load, submitting, confirmingDecline, confirmingDelete]);

  const filteredRows = useMemo(() => {
    if (paymentFilter === "all") return rows;
    return rows.filter((r) => {
      const st = (r.latest_payment_status || r.status || "").toLowerCase();
      if (paymentFilter === "approved") return st === "approved" || st === "verified";
      if (paymentFilter === "rejected") return st === "rejected";
      if (paymentFilter === "flagged") return st === "flagged";
      return st === "pending" || st === "pending_payment" || st === "payment_submitted" || !st;
    });
  }, [rows, paymentFilter]);

  const selected = useMemo(
    () => filteredRows.find((r) => String(r.id) === String(selectedId)) ?? rows.find((r) => String(r.id) === String(selectedId)) ?? null,
    [filteredRows, rows, selectedId]
  );

  const schemaMissing = rows.some((r) => r.review_schema_ready === false);

  const closeModal = useCallback(() => {
    setSelectedId(null);
    setConfirmingDecline(false);
    setConfirmingDelete(false);
    setDeclineReason("");
    setFeedback(null);
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, closeModal]);

  const submitDecision = async (decision: "approved" | "declined") => {
    if (!selected) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/registrations/${selected.id}/decision`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reason: decision === "declined" ? declineReason.trim() : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Could not record decision." });
        return;
      }
      setConfirmingDecline(false);
      setDeclineReason("");
      setFeedback({
        type: "ok",
        text:
          decision === "approved"
            ? "Registration approved. Payment verification remains independent."
            : "Registration declined. Payment status was not changed.",
      });
      await load(true);
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error while saving decision." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRegistration = async () => {
    if (!selected) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/registrations/${selected.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Could not remove registration." });
        return;
      }
      closeModal();
      await load(true);
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error while removing registration." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {schemaMissing && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Registration review columns are not yet applied in Supabase. Run{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-amber-950 ring-1 ring-amber-200">
              supabase/migrations/20261222000006_registration_review_status.sql
            </code>{" "}
            in the Supabase SQL Editor to enable persistent Approve / Decline decisions.
          </span>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            aria-label="Search registrations"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, team, leader, email, phone, college..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by registration status">
            {(
              [
                ["all", "All"],
                ["pending", "Pending review"],
                ["approved", "Approved"],
                ["declined", "Declined"],
              ] as const
            ).map(([val, label]) => {
              const active = reviewFilter === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setReviewFilter(val)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <select
            aria-label="Filter by payment status"
            value={paymentFilter}
            onChange={(e) =>
              setPaymentFilter(
                e.target.value as "all" | "pending" | "approved" | "rejected" | "flagged"
              )
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">Payment: All</option>
            <option value="pending">Payment: Pending</option>
            <option value="approved">Payment: Verified</option>
            <option value="flagged">Payment: Flagged</option>
            <option value="rejected">Payment: Rejected</option>
          </select>
        </div>
      </div>

      {/* Loading / Empty */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
          Loading registrations...
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No registrations match your search or status filter.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Team</th>
                    <th className="px-4 py-3">Leader</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">College</th>
                    <th className="px-4 py-3 text-center">Members</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Review Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((r) => (
                    <tr
                      key={String(r.id)}
                      onClick={() => {
                        setSelectedId(r.id);
                        setConfirmingDecline(false);
                        setConfirmingDelete(false);
                        setDeclineReason("");
                        setFeedback(null);
                      }}
                      className="cursor-pointer transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-indigo-700">
                        {r.registration_code}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {r.team_name}
                      </td>
                      <td className="px-4 py-3 text-slate-800">
                        {r.leader_name || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {r.leader_email || "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {r.leader_phone || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[180px] truncate">
                        {r.institution}
                      </td>
                      <td className="px-4 py-3 text-center font-medium text-slate-800">
                        {r.member_count}
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatDate(r.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <PaymentBadge row={r} />
                      </td>
                      <td className="px-4 py-3">
                        <ReviewStatusBadge status={r.review_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / Tablet Cards */}
          <div className="grid gap-3 lg:hidden">
            {filteredRows.map((r) => (
              <button
                key={String(r.id)}
                type="button"
                onClick={() => {
                  setSelectedId(r.id);
                  setConfirmingDecline(false);
                  setConfirmingDelete(false);
                  setDeclineReason("");
                  setFeedback(null);
                }}
                className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-indigo-300"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="font-mono text-xs font-semibold text-indigo-700">
                    {r.registration_code}
                  </code>
                  <ReviewStatusBadge status={r.review_status} />
                </div>
                <div className="mt-2 text-sm font-bold text-slate-900">{r.team_name}</div>
                <div className="mt-0.5 text-xs text-slate-500">{r.institution}</div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-700">
                  <div>
                    <span className="text-slate-400">Leader: </span>
                    {r.leader_name || "—"}
                  </div>
                  <div>
                    <span className="text-slate-400">Members: </span>
                    {r.member_count}
                  </div>
                  <div className="col-span-2 truncate">
                    <span className="text-slate-400">Email: </span>
                    {r.leader_email || "—"}
                  </div>
                  <div>
                    <span className="text-slate-400">Phone: </span>
                    {r.leader_phone || "—"}
                  </div>
                  <div>
                    <span className="text-slate-400">Date: </span>
                    {formatDate(r.created_at)}
                  </div>
                </div>
                <div className="mt-3 border-t border-slate-100 pt-2.5">
                  <PaymentBadge row={r} />
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Detail & Decision Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reg-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-slate-200">
                    {selected.registration_code}
                  </code>
                  <ReviewStatusBadge status={selected.review_status} />
                </div>
                <h2 id="reg-modal-title" className="mt-2 text-xl font-bold text-slate-900">
                  {selected.team_name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Team Code: <span className="font-mono text-slate-700">{selected.team_code}</span> ·{" "}
                  {selected.institution}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close registration details"
                onClick={closeModal}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {feedback && (
                <div
                  role="alert"
                  className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
                    feedback.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {/* Summary Strip */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    Registered
                  </div>
                  <div className="mt-1 font-semibold text-slate-900">
                    {formatDateTime(selected.created_at)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    Team Size
                  </div>
                  <div className="mt-1 font-semibold text-slate-900">
                    {selected.member_count} participant(s)
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                    Payment Status (Separate)
                  </div>
                  <div className="mt-1.5">
                    <PaymentBadge row={selected} />
                  </div>
                </div>
              </div>

              {/* Recorded Decision Banner */}
              {selected.review_status !== "pending" && (
                <div
                  className={`rounded-xl border p-4 text-xs ${
                    selected.review_status === "approved"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span className="uppercase tracking-wide">
                      Registration {selected.review_status}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] opacity-80">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(selected.review_decided_at)}
                    </span>
                  </div>
                  {selected.review_decided_by_name && (
                    <div className="mt-1 opacity-85">
                      Decided by: {selected.review_decided_by_name}
                    </div>
                  )}
                  {selected.review_reason && (
                    <div className="mt-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-rose-800">
                      Reason: {selected.review_reason}
                    </div>
                  )}
                </div>
              )}

              {/* Participant Roster Cards */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Participant Details
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {selected.members.map((m) => {
                    const isLeader = m.role === "leader";
                    return (
                      <div
                        key={String(m.id)}
                        className={`rounded-xl border p-4 text-xs ${
                          isLeader
                            ? "border-indigo-200 bg-indigo-50/40"
                            : "border-slate-200 bg-slate-50/70"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-bold text-slate-900">{m.full_name}</div>
                          {isLeader ? (
                            <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                              Team Leader
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-700">
                              Member
                            </span>
                          )}
                        </div>
                        <div className="mt-3 space-y-1.5 text-slate-600">
                          <div className="flex items-center gap-2">
                            <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{m.email}</span>
                          </div>
                          <div className="flex items-center gap-2 font-mono">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{m.phone || "—"}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{m.institution || selected.institution}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>
                              {[m.department, m.year_of_study].filter(Boolean).join(" · ") || "—"}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Decline Confirmation Panel */}
              {confirmingDecline && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                    Confirm Registration Decline
                  </div>
                  <p className="text-xs text-rose-800">
                    This will mark team <strong>{selected.team_name}</strong>&apos;s registration as{" "}
                    <strong>Declined</strong>. Payment status will remain unchanged.
                  </p>
                  <div>
                    <label
                      htmlFor="decline-reason-input"
                      className="block text-[11px] font-medium text-rose-900"
                    >
                      Optional Decline Reason
                    </label>
                    <textarea
                      id="decline-reason-input"
                      rows={2}
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      placeholder="Enter reason (optional)..."
                      className="mt-1 w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitDecision("declined")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Confirm Decline
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setConfirmingDecline(false)}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Remove Registration Panel (super_admin only) */}
              {canDelete && !confirmingDecline && (
                <div className="border-t border-slate-100 pt-3">
                  {!confirmingDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(true)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove registration &amp; team from Supabase
                    </button>
                  ) : (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-2.5">
                      <p>
                        Permanently remove team <strong>{selected.team_name}</strong> ({selected.member_count} participant(s)) and update all dashboard counts immediately?
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleDeleteRegistration}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60"
                        >
                          {submitting && <Loader2 className="h-3 w-3 animate-spin" />}
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmingDelete(false)}
                          className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer: Strictly APPROVE & DECLINE only */}
            {canDecide && selected.review_status === "pending" && !confirmingDecline && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <p className="text-[11px] text-slate-500">
                  Registration approval does not modify payment verification status.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirmingDecline(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-rose-500 disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" />
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitDecision("approved")}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Approve
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
