"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Trash2, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import type { PlaceholderIssue } from "@/lib/types";

interface DevDataState {
  sampleCounts: Record<string, { sample: number; live: number }>;
  readiness: {
    issues: PlaceholderIssue[];
    hasDummyPaymentConfig: boolean;
    sampleTotal: number;
    isProductionReady: boolean;
  };
}

export function AdminDevDataClient() {
  const [state, setState] = useState<DevDataState | null>(null);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/dev-data");
      const data = await res.json();
      if (res.ok) setState(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleClearSample = async () => {
    if (
      !confirm(
        "Remove ALL sample development records (is_sample = 1)? Your live records, edited settings, and admin accounts will be kept intact."
      )
    ) {
      return;
    }
    setClearing(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/dev-data", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setState({ sampleCounts: data.sampleCounts, readiness: data.readiness });
        setMsg(
          `Cleared sample records (events: ${data.deleted.evt}, registrations: ${data.deleted.reg}, payments: ${data.deleted.pay}).`
        );
      }
    } finally {
      setClearing(false);
    }
  };

  if (loading || !state) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Inspecting database readiness...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {msg}
        </div>
      )}

      {/* Sample vs Live Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Sample vs. Live Records</h2>
            <p className="text-xs text-slate-500">
              Development seed records are strictly isolated with <code>is_sample = 1</code>.
            </p>
          </div>
          {state.readiness.sampleTotal > 0 && (
            <button
              type="button"
              disabled={clearing}
              onClick={handleClearSample}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
            >
              {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Clear All Sample Data
            </button>
          )}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(state.sampleCounts).map(([table, c]) => (
            <div key={table} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="font-semibold capitalize text-slate-800">
                {table.replace(/_/g, " ")}
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-slate-500">Live records</span>
                <span className="font-bold text-emerald-700">{c.live}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-slate-500">Sample records</span>
                <span className="font-bold text-amber-700">{c.sample}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Go-Live Placeholder Audit */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2">
          {state.readiness.isProductionReady ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-amber-600" />
          )}
          <h2 className="text-lg font-bold text-slate-900">
            Placeholder Token Audit ({state.readiness.issues.length})
          </h2>
        </div>

        {state.readiness.hasDummyPaymentConfig && (
          <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            Active payment configuration is still flagged as <strong>Dummy / Development</strong>. Update it in{" "}
            <Link href="/admin/payments" className="font-semibold underline">
              Payments & OCR → Payment Configuration
            </Link>
            .
          </div>
        )}

        {state.readiness.issues.length === 0 ? (
          <p className="mt-3 text-xs text-emerald-700">
            All template placeholder tokens have been replaced!
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Location</th>
                  <th className="py-2 pr-4">Placeholder Token</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.readiness.issues.map((issue, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-4 font-medium text-slate-800">{issue.label}</td>
                    <td className="py-2.5 pr-4">
                      <code className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] text-amber-900">
                        {issue.token}
                      </code>
                    </td>
                    <td className="py-2.5">
                      <Link
                        href={issue.editPath}
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        Configure →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
