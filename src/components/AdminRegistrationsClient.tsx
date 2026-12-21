"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Search, Loader2 } from "lucide-react";
import { SampleBadge, StatusBadge } from "./StatusBadge";

interface RegistrationRow {
  id: number;
  registration_code: string;
  event_title: string;
  team_code: string;
  team_name: string;
  institution: string;
  track: string;
  status: string;
  amount_due: number;
  leader_name: string;
  leader_email: string;
  leader_phone: string;
  member_count: number;
  is_sample: number;
  created_at: string;
  notes: string;
  members: Array<{
    id: number;
    full_name: string;
    email: string;
    phone: string;
    role: string;
    department: string;
    year_of_study: string;
  }>;
}

export function AdminRegistrationsClient({ canExport }: { canExport: boolean }) {
  const [rows, setRows] = useState<RegistrationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sampleFilter, setSampleFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (sampleFilter !== "all") qs.set("sample", sampleFilter);
      if (search.trim()) qs.set("q", search.trim());
      const res = await fetch(`/api/admin/registrations?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) setRows(data.registrations);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sampleFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (id: number, status: string) => {
    await fetch(`/api/admin/registrations/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, notes: "" }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, team, email..."
              className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All statuses</option>
            <option value="pending_payment">Pending Payment</option>
            <option value="payment_submitted">Payment Submitted</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="waitlisted">Waitlisted</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            value={sampleFilter}
            onChange={(e) => setSampleFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All records</option>
            <option value="exclude">Live only</option>
            <option value="only">Sample only</option>
          </select>
        </div>

        {canExport && (
          <a
            href="/api/admin/registrations/export"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading registrations...
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No registrations match the current filters.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Leader</th>
                  <th className="px-4 py-3">Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <React.Fragment key={r.id}>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        <div>{r.registration_code}</div>
                        {Boolean(r.is_sample) && (
                          <div className="mt-1">
                            <SampleBadge label="Sample" />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{r.team_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.member_count} member(s) · {r.institution}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{r.event_title}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{r.leader_name}</div>
                        <div className="text-[11px] text-slate-500">{r.leader_email}</div>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {r.amount_due > 0 ? `INR ${r.amount_due}` : "Free"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                            className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {expandedId === r.id ? "Hide Roster" : "Roster"}
                          </button>
                          <select
                            value={r.status}
                            onChange={(e) => updateStatus(r.id, e.target.value)}
                            className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                          >
                            <option value="pending_payment">pending_payment</option>
                            <option value="payment_submitted">payment_submitted</option>
                            <option value="verified">verified</option>
                            <option value="rejected">rejected</option>
                            <option value="waitlisted">waitlisted</option>
                            <option value="cancelled">cancelled</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                    {expandedId === r.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={7} className="px-6 py-4">
                          <div className="text-xs font-bold text-slate-800">
                            Team Roster ({r.team_code})
                          </div>
                          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            {r.members.map((m) => (
                              <div
                                key={m.id}
                                className="rounded-lg border border-slate-200 bg-white p-3 text-[11px]"
                              >
                                <div className="font-semibold text-slate-900">
                                  {m.full_name}{" "}
                                  <span className="ml-1 uppercase text-indigo-600">{m.role}</span>
                                </div>
                                <div className="text-slate-600">{m.email}</div>
                                <div className="text-slate-500">{m.phone}</div>
                                {(m.department || m.year_of_study) && (
                                  <div className="text-slate-500">
                                    {m.department} {m.year_of_study}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
