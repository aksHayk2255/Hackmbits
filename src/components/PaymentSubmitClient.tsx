"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Loader2,
  Upload,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";

interface PaymentInfoResponse {
  registration: {
    registration_code: string;
    team_name: string;
    team_code: string;
    event_title: string;
    event_slug: string;
    status: string;
    amount_due: number;
    registration_fee_label: string;
    payment_required: boolean;
    is_sample: boolean;
  };
  paymentConfig: {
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
    uses_placeholder_upi: boolean;
    upi_uri: string;
    qr_data_url: string;
  } | null;
  paymentVerificationNote: string;
}

interface SubmitResult {
  submission_id: number;
  registration_code: string;
  status: string;
  ocr_status: string;
  ocr_extracted_ref: string;
  ocr_extracted_amount: number | null;
  ocr_match_score: number;
  verification_status: string;
  flags: Array<{ code: string; severity: string; message: string }>;
}

export function PaymentSubmitClient({
  registrationCode,
  initialEmail,
}: {
  registrationCode: string;
  initialEmail?: string;
}) {
  const [info, setInfo] = useState<PaymentInfoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [leaderEmail, setLeaderEmail] = useState(initialEmail || "");
  const [method, setMethod] = useState("upi");
  const [transactionRef, setTransactionRef] = useState("");
  const [amountClaimed, setAmountClaimed] = useState("");
  const [payerName, setPayerName] = useState("");
  const [paidAtLabel, setPaidAtLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [copiedKey, setCopiedKey] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/public/registrations/${registrationCode}/payment-info`);
        const data = await res.json();
        if (!res.ok) {
          if (active) setLoadError(data.error || "Could not load registration payment info.");
          return;
        }
        if (active) {
          setInfo(data);
          setAmountClaimed(data.registration.amount_due ? String(data.registration.amount_due) : "");
        }
      } catch {
        if (active) setLoadError("Network error while loading payment details.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [registrationCode]);

  const handleFileChange = (f: File | null) => {
    setFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (f) {
      setPreviewUrl(URL.createObjectURL(f));
    } else {
      setPreviewUrl("");
    }
  };

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    if (!file) {
      setSubmitError("Please upload your payment confirmation screenshot.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("registration_code", registrationCode);
      fd.set("leader_email", leaderEmail);
      fd.set("method", method);
      fd.set("transaction_ref", transactionRef);
      fd.set("amount_claimed", amountClaimed);
      fd.set("payer_name", payerName);
      fd.set("paid_at_label", paidAtLabel);
      fd.set("screenshot", file);

      const res = await fetch("/api/public/payments/submit", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Payment submission failed.");
        return;
      }
      setResult(data);
    } catch {
      setSubmitError("Network error while uploading payment proof.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-600">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading payment configuration...
      </div>
    );
  }

  if (loadError || !info) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-800">
        {loadError || "Registration not found."}
      </div>
    );
  }

  if (result) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-8 shadow-xs">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-9 w-9 text-emerald-600" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">Payment Proof Submitted</h2>
            <p className="text-xs text-slate-600">
              Submission #{result.submission_id} for{" "}
              <code className="font-mono font-semibold">{result.registration_code}</code>
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">OCR Status</div>
            <div className="mt-1 text-sm font-bold capitalize text-slate-900">
              {result.ocr_status}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Match Score</div>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {result.ocr_match_score} / 100
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Review Queue Status</div>
            <div className="mt-1 text-sm font-bold capitalize text-slate-900">
              {result.verification_status}
            </div>
          </div>
        </div>

        {result.flags.length > 0 && (
          <div className="mt-5 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Automated Checks
            </div>
            {result.flags.map((f, idx) => (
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
                <span className="font-semibold">{f.code}:</span> {f.message}
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/status?code=${result.registration_code}&email=${encodeURIComponent(leaderEmail)}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Track Status <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const cfg = info.paymentConfig;

  return (
    <div className="space-y-6">
      {cfg?.is_dummy && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <div className="font-bold">DUMMY / DEVELOPMENT PAYMENT CONFIGURATION</div>
            <p className="mt-0.5 text-xs text-amber-900">
              Do NOT send real money. This template uses placeholder payment details for development
              and OCR testing. Configure real organizer details in Admin Dashboard → Payments before going live.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Payment Instructions & QR */}
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Amount Due
            </div>
            <div className="mt-1 text-3xl font-extrabold text-slate-900">
              {info.registration.amount_due > 0
                ? `INR ${info.registration.amount_due}`
                : info.registration.registration_fee_label}
            </div>
            <div className="mt-2 text-xs text-slate-600">
              Team: <span className="font-semibold text-slate-900">{info.registration.team_name}</span>
              <br />
              Code: <code className="font-mono font-bold text-slate-900">{info.registration.registration_code}</code>
              <br />
              Event: <span className="font-medium text-slate-800">{info.registration.event_title}</span>
            </div>

            {cfg?.qr_data_url && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cfg.qr_data_url}
                  alt="UPI Payment QR Code"
                  className="mx-auto h-44 w-44 rounded-lg border border-white bg-white p-1"
                />
                <p className="mt-2 text-[11px] font-medium text-slate-500">
                  {cfg.uses_placeholder_upi
                    ? "Placeholder QR — demo.eventhub@dummybank"
                    : "Scan with any UPI app"}
                </p>
              </div>
            )}

            {cfg && (
              <div className="mt-5 space-y-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">UPI ID</div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <code className="truncate font-mono font-semibold text-slate-900">
                      {cfg.upi_id}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyValue("upi", cfg.upi_id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedKey === "upi" ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Bank Transfer (Placeholder / Configured)</div>
                  <dl className="mt-1 space-y-1 text-slate-700">
                    <div>Account Name: <span className="font-medium text-slate-900">{cfg.bank_account_name}</span></div>
                    <div>Account No: <span className="font-mono font-medium text-slate-900">{cfg.bank_account_number}</span></div>
                    <div>IFSC: <span className="font-mono font-medium text-slate-900">{cfg.bank_ifsc}</span></div>
                    <div>Bank: <span className="font-medium text-slate-900">{cfg.bank_name}</span></div>
                  </dl>
                </div>
              </div>
            )}
          </div>

          {info.paymentVerificationNote && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600">
              {info.paymentVerificationNote}
            </div>
          )}
        </div>

        {/* Upload Proof Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-3"
        >
          <h2 className="text-lg font-bold text-slate-900">Submit Payment Verification Proof</h2>
          <p className="mt-1 text-xs text-slate-500">
            Uploaded screenshots are stored privately, checked for duplicate reuse, and scanned with OCR for organizer review.
          </p>

          {submitError && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Team Leader Email (for verification) *
              </label>
              <input
                type="email"
                required
                value={leaderEmail}
                onChange={(e) => setLeaderEmail(e.target.value)}
                placeholder="leader@example.invalid"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Method *</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer (NEFT / IMPS)</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Amount Paid (INR) *</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amountClaimed}
                onChange={(e) => setAmountClaimed(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Transaction / UTR Reference *
              </label>
              <input
                type="text"
                required
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g. 12-digit UTR or TXN ID"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Payer Name</label>
              <input
                type="text"
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="Name on payment account"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Payment Date / Time (Optional)
              </label>
              <input
                type="text"
                value={paidAtLabel}
                onChange={(e) => setPaidAtLabel(e.target.value)}
                placeholder="e.g. 15 Mar 2026 10:42 AM"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Payment Screenshot (PNG, JPEG, or WEBP · max 5 MB) *
              </label>
              <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40">
                <Upload className="h-6 w-6 text-slate-400" />
                <span className="mt-2 text-xs font-semibold text-slate-700">
                  {file ? file.name : "Click to select receipt screenshot"}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  Ensure UTR/transaction ID, amount, and payment status are clearly visible.
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>

              {previewUrl && (
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Selected receipt preview"
                    className="mx-auto max-h-64 rounded-lg object-contain"
                  />
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Uploading & Running OCR..." : "Submit Payment Proof"}
          </button>
        </form>
      </div>
    </div>
  );
}
