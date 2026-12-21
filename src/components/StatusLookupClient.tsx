"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Printer,
  Search,
  Loader2,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import { StatusBadge, SampleBadge } from "./StatusBadge";

interface StatusResult {
  registration: {
    registration_code: string;
    status: string;
    amount_due: number;
    payment_required: boolean;
    is_sample: boolean;
    event_title: string;
    date_label: string;
    venue: string;
    team_code: string;
    team_name: string;
    institution: string;
    track: string;
  };
  members: Array<{
    full_name: string;
    role: string;
    institution: string;
    department: string;
    year_of_study: string;
  }>;
  submissions: Array<{
    id: number;
    method: string;
    transaction_ref: string;
    amount_claimed: number;
    ocr_status: string;
    ocr_match_score: number;
    verification_status: string;
    rejection_reason: string;
    created_at: string;
    reviewed_at: string | null;
  }>;
}

export function StatusLookupClient({
  initialCode,
  initialEmail,
}: {
  initialCode?: string;
  initialEmail?: string;
}) {
  const [code, setCode] = useState(initialCode || "");
  const [email, setEmail] = useState(initialEmail || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<StatusResult | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setData(null);
    setLoading(true);
    try {
      const res = await fetch("/api/public/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_code: code.trim(),
          leader_email: email.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not find matching registration.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while looking up status.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleLookup}
        className="print:hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="status-reg-code"
              className="block text-xs font-semibold text-slate-700"
            >
              Registration Code *
            </label>
            <input
              id="status-reg-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. EVT-XXXXXX"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
          <div>
            <label
              htmlFor="status-leader-email"
              className="block text-xs font-semibold text-slate-700"
            >
              Team Leader Email *
            </label>
            <input
              id="status-leader-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="leader@example.invalid"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Both registration code and team leader email are required to protect participant privacy.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Check Status
        </button>
      </form>

      {data && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-900">
                  {data.registration.registration_code}
                </code>
                <StatusBadge status={data.registration.status} />
                {data.registration.is_sample && <SampleBadge label="Sample" />}
              </div>
              <h2 className="mt-2 text-xl font-bold text-slate-900">
                {data.registration.team_name}
              </h2>
              <p className="text-sm text-slate-600">{data.registration.event_title}</p>
            </div>
            <div className="print:hidden flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Confirmation
              </button>
              {data.registration.payment_required &&
                ["pending_payment", "rejected"].includes(data.registration.status) && (
                  <Link
                    href={`/payment/${data.registration.registration_code}?email=${encodeURIComponent(email)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  >
                    {data.registration.status === "rejected"
                      ? "Resubmit Payment Proof"
                      : "Submit Payment Proof"}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 text-xs">
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-slate-500">Team Code</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900">
                {data.registration.team_code}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-slate-500">Institution</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {data.registration.institution}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-slate-500">Fee Due</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {data.registration.payment_required
                  ? `INR ${data.registration.amount_due}`
                  : "Free"}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900">Team Roster</h3>
            <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {data.members.map((m, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{m.full_name}</span>
                    <span className="ml-2 text-slate-500">{m.department || m.institution}</span>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {data.submissions.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900">Payment Submissions</h3>
              <div className="mt-2 space-y-2.5">
                {data.submissions.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono font-semibold text-slate-900">
                        Ref: {s.transaction_ref} · INR {s.amount_claimed}
                      </div>
                      <StatusBadge status={s.verification_status} />
                    </div>
                    <div className="mt-1 text-slate-500">
                      Method: {s.method.toUpperCase()} · OCR: {s.ocr_status} ({s.ocr_match_score}/100) · Submitted: {s.created_at}
                    </div>
                    {s.rejection_reason && (
                      <div className="mt-2 rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-rose-800">
                        <span className="font-semibold">Reason:</span> {s.rejection_reason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
