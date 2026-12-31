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
import {
  verifyPaymentScreenshotInBrowser,
  type PaymentScreenshotCheckResult,
} from "@/lib/payment-screenshot-check";

interface PaymentInfoResponse {
  registration: {
    registration_code: string;
    team_name: string;
    team_code: string;
    event_title: string;
    event_slug: string;
    status: string;
    member_count?: number;
    fee_per_team?: number;
    amount_due: number;
    registration_fee_label: string;
    payment_required: boolean;
    is_sample: boolean;
  };
  paymentConfig: {
    upi_id: string;
    upi_payee_name: string;
    uses_placeholder_upi: boolean;
    qr_source?: "uploaded" | "generated" | "none";
    upi_uri: string;
    qr_data_url: string;
  } | null;
}

interface SubmitResult {
  submission_id: string | number;
  registration_code: string;
  status: string;
  verification_status: string;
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
  const [payerName, setPayerName] = useState("");
  const [paidAtLabel, setPaidAtLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [scanState, setScanState] = useState<"idle" | "scanning" | "valid" | "invalid">("idle");
  const [scanResult, setScanResult] = useState<PaymentScreenshotCheckResult | null>(null);
  const scanSeqRef = React.useRef(0);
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

  const handleFileChange = async (f: File | null) => {
    setFile(f);
    setScanResult(null);
    setSubmitError("");
    const seq = ++scanSeqRef.current;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (f) {
      setPreviewUrl(URL.createObjectURL(f));
      setScanState("scanning");
      const expected = info?.registration.amount_due || 800;
      const res = await verifyPaymentScreenshotInBrowser(f, expected);
      if (scanSeqRef.current !== seq) return;
      setScanResult(res);
      setScanState(res.isValid ? "valid" : "invalid");
      if (res.transactionId) {
        setTransactionRef(res.transactionId);
      }
    } else {
      setPreviewUrl("");
      setScanState("idle");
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
      setSubmitError("Please upload your payment screenshot (PNG, JPG, JPEG, or WEBP).");
      return;
    }
    if (scanState === "scanning") {
      setSubmitError("Please wait while we verify your payment screenshot.");
      return;
    }
    if (scanState === "invalid") {
      setSubmitError(
        scanResult?.reason ||
          `Please upload a valid ₹${info?.registration.amount_due || 800} payment screenshot showing the amount or Transaction / UTR ID.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("registration_code", registrationCode);
      fd.set("leader_email", leaderEmail);
      fd.set("method", method);
      if (transactionRef.trim()) fd.set("transaction_ref", transactionRef.trim());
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
      setSubmitError("Network error while uploading payment screenshot.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-600">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading payment details...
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
            <h2 className="text-xl font-bold uppercase tracking-wide text-slate-900">
              PAYMENT SUBMITTED SUCCESSFULLY
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Your payment is awaiting administrator verification.
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Registration code:{" "}
              <code className="font-mono font-semibold text-slate-800">
                {result.registration_code}
              </code>
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/status?code=${result.registration_code}&email=${encodeURIComponent(leaderEmail)}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Track Status <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Open Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const cfg = info.paymentConfig;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Payment Instructions & QR */}
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Payable Amount
            </div>
            <div className="mt-1 text-3xl font-extrabold text-slate-900">
              {info.registration.amount_due > 0
                ? `₹${info.registration.amount_due}`
                : info.registration.registration_fee_label}
            </div>
            <div className="mt-2 text-xs text-slate-600">
              Team: <span className="font-semibold text-slate-900">{info.registration.team_name}</span>
              <br />
              Code: <code className="font-mono font-bold text-slate-900">{info.registration.registration_code}</code>
              <br />
              Registration Fee: <span className="font-medium text-slate-800">₹{info.registration.fee_per_team ?? info.registration.amount_due ?? 800} per team</span>
              {typeof info.registration.member_count === "number" && info.registration.member_count > 0 && (
                <>
                  <br />
                  Members: <span className="font-medium text-slate-800">{info.registration.member_count} participant{info.registration.member_count > 1 ? "s" : ""}</span>
                </>
              )}
            </div>

            {cfg?.qr_data_url && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cfg.qr_data_url}
                  alt="Official Google Pay QR Code"
                  className="mx-auto h-44 w-44 rounded-lg border border-white bg-white p-1 object-contain"
                />
                <p className="mt-2 text-[11px] font-medium text-slate-500">
                  {cfg.qr_source === "generated"
                    ? `Dynamic UPI QR · ₹${info.registration.amount_due}`
                    : cfg.qr_source === "uploaded"
                    ? "Official Google Pay QR"
                    : "Scan with Google Pay or any UPI app"}
                </p>
              </div>
            )}

            {cfg?.upi_id ? (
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
                      {copiedKey === "upi" ? "Copied" : "Copy UPI ID"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>Official Google Pay / UPI details have not been configured yet.</span>
              </div>
            )}

            <ol className="mt-5 list-decimal space-y-1.5 pl-4 text-xs text-slate-600">
              <li>Scan the QR code using Google Pay.</li>
              <li>Pay the displayed registration amount.</li>
              <li>Upload the payment screenshot.</li>
              <li>Submit for manual verification.</li>
            </ol>
          </div>
        </div>

        {/* Upload Screenshot Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-3"
        >
          <h2 className="text-lg font-bold text-slate-900">Upload Payment Screenshot</h2>
          <p className="mt-1 text-xs text-slate-500">
            Scan the QR code, complete payment using Google Pay or any UPI app, and upload your screenshot. An administrator will verify it manually.
          </p>

          {submitError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Team Leader Email *
              </label>
              <input
                type="email"
                required
                value={leaderEmail}
                onChange={(e) => setLeaderEmail(e.target.value)}
                placeholder="leader@example.com"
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
                <option value="upi">Google Pay / UPI</option>
                <option value="bank_transfer">Bank Transfer (NEFT / IMPS)</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Transaction / UTR Reference (Optional)
              </label>
              <input
                type="text"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="Optional reference ID"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Payer Name (Optional)</label>
              <input
                type="text"
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="Name on payment account"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Payment Date / Time (Optional)
              </label>
              <input
                type="text"
                value={paidAtLabel}
                onChange={(e) => setPaidAtLabel(e.target.value)}
                placeholder="e.g. 10 Jan 2027 10:42 AM"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Payment Screenshot (PNG, JPG, JPEG, or WEBP · max 5 MB) *
              </label>
              <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40">
                <Upload className="h-6 w-6 text-slate-400" />
                <span className="mt-2 text-xs font-semibold text-slate-700">
                  {file ? file.name : "Click to select payment screenshot"}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  Make sure the paid amount and transaction confirmation are clearly visible.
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
                    alt="Selected payment screenshot preview"
                    className="mx-auto max-h-64 rounded-lg object-contain"
                  />
                </div>
              )}

              {scanState === "scanning" && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-800">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  <span>Checking screenshot for ₹{info.registration.amount_due || 800} and Transaction ID...</span>
                </div>
              )}
              {scanState === "valid" && scanResult && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{scanResult.summary}</span>
                </div>
              )}
              {scanState === "invalid" && scanResult && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{scanResult.reason}</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || scanState === "scanning" || scanState === "invalid"}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {(submitting || scanState === "scanning") && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            {submitting
              ? "Uploading Screenshot..."
              : scanState === "scanning"
              ? "Checking Screenshot..."
              : "Submit Payment for Verification"}
          </button>
        </form>
      </div>
    </div>
  );
}
