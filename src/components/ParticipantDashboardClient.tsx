"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  CreditCard,
  ShieldCheck,
  Megaphone,
  UserCog,
  LogOut,
  Plus,
  Trash2,
  Loader2,
  Upload,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Copy,
} from "lucide-react";
import { CountdownTimer } from "./CountdownTimer";
import { HackMbitsLogo } from "./HackMbitsLogo";

type Tab = "overview" | "team" | "members" | "payment" | "status" | "announcements" | "profile";

interface DashboardPayload {
  user: { id: string | number; full_name: string; email: string; phone: string; college: string };
  config: {
    eventName: string;
    editionLabel: string;
    dateLabel: string;
    venue: string;
    eventStartIso: string;
    feePerParticipant: number;
    teamSizeMin: number;
    teamSizeMax: number;
    registrationOpen: boolean;
  };
  registration: {
    id: string | number;
    registration_code: string;
    status: string;
    review_status: "pending" | "approved" | "declined";
    review_reason: string;
    amount_due: number;
    payment_required: boolean;
  } | null;
  team: {
    id: string | number;
    team_code: string;
    name: string;
    institution: string;
    track: string;
  } | null;
  members: Array<{
    id: string | number;
    full_name: string;
    email: string;
    phone: string;
    institution: string;
    department: string;
    year_of_study: string;
    role: "leader" | "member";
  }>;
  submissions: Array<{
    id: string | number;
    method: string;
    transaction_ref: string;
    amount_claimed: number;
    verification_status: string;
    rejection_reason: string;
    created_at: string;
  }>;
  paymentConfig: {
    upi_id: string;
    upi_payee_name: string;
    uses_placeholder_upi: boolean;
    qr_source?: "uploaded" | "generated" | "none";
    qr_data_url: string;
  } | null;
  announcements: Array<{
    id: string | number;
    title: string;
    body: string;
    priority: string;
    pinned: boolean;
    created_at: string;
  }>;
}

interface ExtraMemberDraft {
  full_name: string;
  email: string;
  phone: string;
  college: string;
  course: "B.Tech" | "MCA" | "BCA";
}

function deriveStatusLabel(data: DashboardPayload): { label: string; color: string } {
  if (!data.registration) {
    return { label: "Draft — Team Not Created", color: "text-slate-300 border-slate-700 bg-slate-900" };
  }
  const r = data.registration;
  if (r.review_status === "approved") {
    return { label: "Registration Confirmed", color: "text-emerald-300 border-emerald-400/40 bg-emerald-500/15" };
  }
  if (r.review_status === "declined") {
    return { label: "Registration Declined", color: "text-rose-300 border-rose-400/40 bg-rose-500/15" };
  }
  const latest = data.submissions[0];
  if (latest?.verification_status === "approved" || r.status === "verified") {
    return { label: "Payment Approved", color: "text-emerald-300 border-emerald-400/40 bg-emerald-500/15" };
  }
  if (latest?.verification_status === "flagged") {
    return { label: "Re-upload Requested", color: "text-orange-200 border-orange-400/40 bg-orange-500/15" };
  }
  if (latest?.verification_status === "rejected" || r.status === "rejected") {
    return { label: "Payment Rejected", color: "text-rose-300 border-rose-400/40 bg-rose-500/15" };
  }
  if (latest || r.status === "payment_submitted") {
    return { label: "Verification Pending", color: "text-amber-200 border-amber-400/40 bg-amber-500/10" };
  }
  if (r.payment_required) {
    return { label: "Pending Payment", color: "text-amber-200 border-amber-400/40 bg-amber-500/10" };
  }
  return { label: "Pending Payment", color: "text-amber-200 border-amber-400/40 bg-amber-500/10" };
}

function formatPaymentBadge(status: string): { label: string; cls: string } {
  if (status === "approved") {
    return { label: "Payment Approved", cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300" };
  }
  if (status === "rejected") {
    return { label: "Payment Rejected", cls: "border-rose-400/40 bg-rose-500/15 text-rose-300" };
  }
  if (status === "flagged") {
    return { label: "Re-upload Requested", cls: "border-orange-400/40 bg-orange-500/15 text-orange-200" };
  }
  return { label: "Verification Pending", cls: "border-amber-400/40 bg-amber-500/15 text-amber-200" };
}

export function ParticipantDashboardClient() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Team creation draft
  const [teamName, setTeamName] = useState("");
  const [leaderCourse, setLeaderCourse] = useState<"B.Tech" | "MCA" | "BCA">("B.Tech");
  const [extras, setExtras] = useState<ExtraMemberDraft[]>([]);
  const [busy, setBusy] = useState(false);

  // Payment upload draft
  const [txRef, setTxRef] = useState("");
  const [payerName, setPayerName] = useState("");
  const [paidAtLabel, setPaidAtLabel] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const handleCopyUpi = async (upiId: string) => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  // Profile draft
  const [profile, setProfile] = useState({ full_name: "", phone: "", college: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/participant/me", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const json = (await res.json()) as DashboardPayload;
      setData(json);
      setProfile({
        full_name: json.user.full_name,
        phone: json.user.phone,
        college: json.user.college,
      });
      setPayerName((prev) => prev || json.user.full_name);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const handleLogout = async () => {
    await fetch("/api/participant/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const addExtra = () => {
    if (extras.length >= 3 || !data) return;
    setExtras((prev) => [
      ...prev,
      { full_name: "", email: "", phone: "", college: data.user.college, course: "B.Tech" },
    ]);
  };

  const removeExtra = (idx: number) =>
    setExtras((prev) => prev.filter((_, i) => i !== idx));

  const updateExtra = (idx: number, field: keyof ExtraMemberDraft, val: string) =>
    setExtras((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: val } : m)));

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
    setBusy(true);
    try {
      const res = await fetch("/api/participant/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_name: teamName,
          leader_course: leaderCourse,
          additional_members: extras,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error || "Could not create team." });
        return;
      }
      setToast({
        type: "ok",
        text: `Team registered! Code: ${json.registration_code}. Fee calculated server-side: ₹${json.amount_due}.`,
      });
      await load();
      setTab(json.amount_due > 0 ? "payment" : "status");
    } catch {
      setToast({ type: "err", text: "Network error while creating team." });
    } finally {
      setBusy(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.registration || !receiptFile) {
      setToast({ type: "err", text: "Please choose a payment screenshot (PNG, JPEG, or WEBP)." });
      return;
    }
    setToast(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("registration_code", data.registration.registration_code);
      fd.append("leader_email", data.user.email);
      fd.append("method", "upi");
      fd.append("transaction_ref", txRef.trim());
      fd.append("amount_claimed", String(data.registration.amount_due));
      fd.append("payer_name", payerName.trim());
      fd.append("paid_at_label", paidAtLabel.trim());
      fd.append("screenshot", receiptFile);

      const res = await fetch("/api/public/payments/submit", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error || "Could not submit payment proof." });
        return;
      }
      setTxRef("");
      setReceiptFile(null);
      setToast({
        type: "ok",
        text: "PAYMENT SUBMITTED SUCCESSFULLY — Your payment is awaiting administrator verification.",
      });
      await load();
    } catch {
      setToast({ type: "err", text: "Network error while uploading receipt." });
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
    setBusy(true);
    try {
      const res = await fetch("/api/participant/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error || "Could not update profile." });
        return;
      }
      setToast({ type: "ok", text: "Profile updated." });
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#020617] text-slate-300">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#00E5FF]" />
        Loading your HACKMBITS dashboard...
      </div>
    );
  }

  const totalDraftCount = 1 + extras.length;
  const feeRate = data.config.feePerParticipant;
  const calculatedDraftFee = totalDraftCount * feeRate;
  const statusInfo = deriveStatusLabel(data);

  const navItems: Array<{ key: Tab; label: string; icon: React.ElementType }> = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "team", label: "My Team", icon: UserPlus },
    { key: "members", label: "Team Members", icon: Users },
    { key: "payment", label: "Payment", icon: CreditCard },
    { key: "status", label: "Registration Status", icon: ShieldCheck },
    { key: "announcements", label: "Announcements", icon: Megaphone },
    { key: "profile", label: "Profile", icon: UserCog },
  ];

  return (
    <div className="flex min-h-screen bg-[#020617] text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#00E5FF]/15 bg-[#04122E]/70 lg:flex">
        <div className="border-b border-[#00E5FF]/15 px-5 py-5">
          <HackMbitsLogo size="sm" subtitle="Participant Portal" />
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                tab === key
                  ? "border border-[#00E5FF]/40 bg-[#0057FF]/25 text-[#00E5FF]"
                  : "border border-transparent text-slate-300 hover:bg-slate-900/80 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </nav>
        <div className="border-t border-[#00E5FF]/15 p-4 space-y-3">
          <div className="rounded-xl border border-slate-800 bg-[#020617] p-3">
            <div className="truncate text-xs font-bold text-white">{data.user.full_name}</div>
            <div className="truncate text-[11px] text-slate-400">{data.user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 py-2 text-xs font-semibold text-slate-300 hover:border-rose-400/50 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col nm-grid-bg">
        {/* Mobile Navigation */}
        <header className="border-b border-[#00E5FF]/15 bg-[#04122E]/90 px-4 py-3 lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <HackMbitsLogo size="sm" />
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300"
            >
              Logout
            </button>
          </div>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {navItems.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                  tab === key
                    ? "bg-[#0057FF] text-white"
                    : "bg-[#020617] text-slate-300 border border-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 p-4 sm:p-8">
          {toast && (
            <div
              role="alert"
              className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                toast.type === "ok"
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/15 text-rose-200"
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* OVERVIEW */}
          {tab === "overview" && (
            <div className="space-y-6">
              <div className="nm-glass rounded-2xl border border-[#00E5FF]/25 p-6">
                <div className="flex flex-wrap items-center justify-between gap-6">
                  <div>
                    <div className="font-code text-[11px] uppercase tracking-[0.2em] text-[#00E5FF]">
                      HACKMBITS 2027 · {data.config.dateLabel}
                    </div>
                    <h1 className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
                      {data.team ? data.team.name : `Welcome, ${data.user.full_name}`}
                    </h1>
                    <div className={`mt-3 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusInfo.color}`}>
                      {statusInfo.label}
                    </div>
                  </div>
                  <CountdownTimer targetIso={data.config.eventStartIso} compact />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Team Size", val: data.team ? `${data.members.length} / 4` : "Not created" },
                  {
                    label: "Total Fee",
                    val: data.registration ? `₹${data.registration.amount_due}` : `₹${feeRate} / person`,
                  },
                  {
                    label: "Payment Status",
                    val: data.submissions[0]?.verification_status?.toUpperCase() ||
                      (data.registration?.payment_required ? "PENDING" : "—"),
                  },
                  {
                    label: "Registration Code",
                    val: data.registration?.registration_code || "—",
                  },
                ].map((c) => (
                  <div key={c.label} className="nm-glass rounded-2xl p-5">
                    <div className="font-code text-[10px] uppercase tracking-wider text-slate-400">
                      {c.label}
                    </div>
                    <div className="mt-2 font-display text-xl font-bold text-white">{c.val}</div>
                  </div>
                ))}
              </div>

              {!data.team && (
                <div className="nm-glass rounded-2xl border border-[#00E5FF]/30 p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">Ready to register your team?</h2>
                    <p className="mt-1 text-xs text-slate-400">
                      You are automatically counted as Member 1. Add up to 3 teammates (₹{feeRate} per participant).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("team")}
                    className="nm-glow-btn rounded-xl px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
                  >
                    Create Team
                  </button>
                </div>
              )}
            </div>
          )}

          {/* MY TEAM / CREATE TEAM */}
          {tab === "team" && (
            <div className="space-y-6">
              {data.team ? (
                <div className="nm-glass rounded-2xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-code text-[11px] uppercase text-[#00E5FF]">Registered Team</div>
                      <h2 className="mt-1 font-display text-2xl font-bold text-white">{data.team.name}</h2>
                    </div>
                    <code className="rounded-lg border border-[#00E5FF]/30 bg-[#020617] px-3 py-1 font-code text-xs font-bold text-[#00E5FF]">
                      {data.registration?.registration_code}
                    </code>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3 text-xs">
                    <div className="rounded-xl border border-slate-800 bg-[#020617] p-3">
                      <div className="text-slate-500">Team Code</div>
                      <div className="mt-1 font-code font-bold text-white">{data.team.team_code}</div>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#020617] p-3">
                      <div className="text-slate-500">College</div>
                      <div className="mt-1 font-semibold text-white">{data.team.institution}</div>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#020617] p-3">
                      <div className="text-slate-500">Total Fee</div>
                      <div className="mt-1 font-bold text-[#00E5FF]">
                        ₹{data.registration?.amount_due ?? 0} ({data.members.length} × ₹{feeRate})
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCreateTeam} className="space-y-6">
                  <div className="nm-glass rounded-2xl p-6 space-y-4">
                    <h2 className="font-display text-xl font-bold text-white">Create Your Team</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300">Team Name *</label>
                        <input
                          type="text"
                          required
                          value={teamName}
                          onChange={(e) => setTeamName(e.target.value)}
                          placeholder="Enter team name"
                          className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300">Team Leader Course *</label>
                        <select
                          value={leaderCourse}
                          onChange={(e) => setLeaderCourse(e.target.value as "B.Tech" | "MCA" | "BCA")}
                          className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
                        >
                          <option value="B.Tech">B.Tech</option>
                          <option value="MCA">MCA</option>
                          <option value="BCA">BCA</option>
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#00E5FF]/25 bg-[#0057FF]/10 p-4 text-xs">
                      <div className="font-code text-[10px] font-bold uppercase tracking-wider text-[#00E5FF]">
                        Member 1 — Team Leader (Auto-included)
                      </div>
                      <div className="mt-1 font-semibold text-white">
                        {data.user.full_name} · {data.user.email} · {data.user.phone}
                      </div>
                      <div className="text-slate-300">{data.user.college}</div>
                    </div>
                  </div>

                  {/* Additional Members */}
                  <div className="nm-glass rounded-2xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-white">
                          Additional Members ({extras.length} / 3)
                        </h3>
                        <p className="text-xs text-slate-400">
                          Solo participation is allowed. Add up to 3 teammates (max 4 total).
                        </p>
                      </div>
                      {extras.length < 3 && (
                        <button
                          type="button"
                          onClick={addExtra}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Member
                        </button>
                      )}
                    </div>

                    {extras.map((m, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-800 bg-[#020617]/80 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-code text-xs font-bold text-[#00E5FF]">
                            Member {idx + 2}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeExtra(idx)}
                            className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <input required placeholder="Full Name *" value={m.full_name} onChange={(e) => updateExtra(idx, "full_name", e.target.value)} className="rounded-lg border border-slate-700 bg-[#04122E] px-3 py-2 text-xs text-white" />
                          <input required type="email" placeholder="Email *" value={m.email} onChange={(e) => updateExtra(idx, "email", e.target.value)} className="rounded-lg border border-slate-700 bg-[#04122E] px-3 py-2 text-xs text-white" />
                          <input required type="tel" placeholder="Phone *" value={m.phone} onChange={(e) => updateExtra(idx, "phone", e.target.value)} className="rounded-lg border border-slate-700 bg-[#04122E] px-3 py-2 text-xs text-white" />
                          <input required placeholder="College *" value={m.college} onChange={(e) => updateExtra(idx, "college", e.target.value)} className="rounded-lg border border-slate-700 bg-[#04122E] px-3 py-2 text-xs text-white sm:col-span-2" />
                          <select value={m.course} onChange={(e) => updateExtra(idx, "course", e.target.value)} className="rounded-lg border border-slate-700 bg-[#04122E] px-3 py-2 text-xs text-white">
                            <option value="B.Tech">B.Tech</option>
                            <option value="MCA">MCA</option>
                            <option value="BCA">BCA</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Live Fee Calculator */}
                  <div className="nm-glass rounded-2xl border border-[#00E5FF]/35 p-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="font-code text-[10px] uppercase tracking-widest text-[#00E5FF]">
                        Live Fee Calculator (Verified Server-Side)
                      </div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-white">
                        ₹{calculatedDraftFee}{" "}
                        <span className="font-code text-xs font-medium text-slate-400">
                          ({totalDraftCount} participant{totalDraftCount > 1 ? "s" : ""} × ₹{feeRate})
                        </span>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="nm-glow-btn inline-flex items-center gap-2 rounded-xl px-6 py-3 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"
                    >
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      Register Team &amp; Proceed
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TEAM MEMBERS */}
          {tab === "members" && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-white">Team Members</h2>
              {data.members.length === 0 ? (
                <div className="nm-glass rounded-2xl p-8 text-center text-sm text-slate-400">
                  No team registered yet. Create your team in the My Team tab.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {data.members.map((m) => (
                    <div key={String(m.id)} className="nm-glass rounded-2xl p-5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-base font-bold text-white">{m.full_name}</span>
                        <span className="rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-code text-[10px] font-bold uppercase text-[#00E5FF]">
                          {m.role}
                        </span>
                      </div>
                      <div className="text-slate-300">{m.email}</div>
                      <div className="font-code text-slate-400">{m.phone}</div>
                      <div className="text-slate-400">{m.institution} · {m.department}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PAYMENT */}
          {tab === "payment" && (
            <div className="space-y-6">
              {!data.registration ? (
                <div className="nm-glass rounded-2xl p-8 text-center text-sm text-slate-400">
                  Create your team first to generate payment instructions and Google Pay / UPI QR code.
                </div>
              ) : (() => {
                const latestSub = data.submissions[0] ?? null;
                const latestStatus = latestSub?.verification_status ?? null;
                const canUpload =
                  !latestSub ||
                  latestStatus === "rejected" ||
                  latestStatus === "flagged";
                const isApproved =
                  latestStatus === "approved" || data.registration.status === "verified";
                const isPendingReview = latestStatus === "pending";
                return (
                <>
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="nm-glass rounded-2xl p-6 space-y-4">
                      <h2 className="font-display text-lg font-bold text-white">Google Pay / UPI Payment</h2>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl border border-slate-800 bg-[#020617] p-3">
                          <div className="text-slate-400">Team Name</div>
                          <div className="mt-0.5 font-bold text-white">{data.team?.name || "—"}</div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#020617] p-3">
                          <div className="text-slate-400">Participants</div>
                          <div className="mt-0.5 font-bold text-white">{data.members.length} (₹{feeRate} / participant)</div>
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#00E5FF]/30 bg-[#0057FF]/10 p-4">
                        <div className="font-code text-[10px] uppercase text-[#00E5FF]">Total Payable Amount</div>
                        <div className="font-display text-3xl font-black text-white">
                          ₹{data.registration.amount_due}
                        </div>
                      </div>
                      {data.paymentConfig?.qr_data_url && (
                        <div className="flex flex-col items-center rounded-xl bg-white p-4">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={data.paymentConfig.qr_data_url}
                            alt="Official Google Pay QR Code"
                            className="h-48 w-48 object-contain"
                          />
                          <div className="mt-2 text-[11px] font-medium text-slate-600">
                            {data.paymentConfig.qr_source === "uploaded"
                              ? "Official Google Pay QR"
                              : "Scan with Google Pay or any UPI app"}
                          </div>
                        </div>
                      )}
                      {data.paymentConfig?.upi_id && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#00E5FF]/25 bg-[#020617] px-3.5 py-2.5 text-xs">
                          <div className="min-w-0">
                            <div className="text-[10px] uppercase tracking-wider text-slate-400">UPI ID</div>
                            <code className="block truncate font-code font-bold text-[#00E5FF]">
                              {data.paymentConfig.upi_id}
                            </code>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyUpi(data.paymentConfig!.upi_id)}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#0057FF]/20 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#0057FF]/35"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            {copiedUpi ? "Copied" : "Copy UPI ID"}
                          </button>
                        </div>
                      )}
                      {(!data.paymentConfig || data.paymentConfig.uses_placeholder_upi) && (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                          Official Google Pay / UPI details have not been configured yet by the organizers.
                        </div>
                      )}
                      <ol className="list-decimal space-y-1.5 pl-4 text-xs text-slate-300">
                        <li>Scan the QR code using Google Pay.</li>
                        <li>Pay the displayed registration amount (<strong>₹{data.registration.amount_due}</strong>).</li>
                        <li>Upload the payment screenshot.</li>
                        <li>Submit for manual verification.</li>
                      </ol>
                    </div>

                    <div className="nm-glass rounded-2xl p-6 space-y-4">
                      <h2 className="font-display text-lg font-bold text-white">
                        {latestStatus === "rejected" || latestStatus === "flagged"
                          ? "Re-upload Payment Screenshot"
                          : "Upload Payment Screenshot"}
                      </h2>

                      {isApproved && (
                        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-xs text-emerald-200">
                          <div className="flex items-center gap-2 font-bold text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" />
                            Payment Approved
                          </div>
                          <p className="mt-1">Your payment has been verified and approved by the event administrator.</p>
                        </div>
                      )}

                      {isPendingReview && (
                        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 p-4 text-xs text-amber-100">
                          <div className="flex items-center gap-2 font-bold uppercase tracking-wide text-amber-300">
                            <Clock className="h-4 w-4" />
                            Payment Submitted Successfully
                          </div>
                          <p className="mt-1">Your payment is awaiting administrator verification.</p>
                        </div>
                      )}

                      {(latestStatus === "rejected" || latestStatus === "flagged") && (
                        <div className={`rounded-xl border p-4 text-xs ${
                          latestStatus === "rejected"
                            ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
                            : "border-orange-400/40 bg-orange-500/15 text-orange-100"
                        }`}>
                          <div className="font-bold uppercase tracking-wide">
                            {latestStatus === "rejected" ? "Payment Rejected" : "Re-upload Requested"}
                          </div>
                          {latestSub?.rejection_reason && (
                            <p className="mt-1">Reason: {latestSub.rejection_reason}</p>
                          )}
                          <p className="mt-1 opacity-85">Please upload a clear, corrected payment screenshot below.</p>
                        </div>
                      )}

                      {canUpload && (
                        <form onSubmit={handlePaymentSubmit} className="space-y-4">
                          <input
                            placeholder="Transaction / UTR Reference (optional)"
                            value={txRef}
                            onChange={(e) => setTxRef(e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white"
                          />
                          <input
                            placeholder="Payer Name (optional)"
                            value={payerName}
                            onChange={(e) => setPayerName(e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white"
                          />
                          <input
                            placeholder="Payment Date/Time (optional)"
                            value={paidAtLabel}
                            onChange={(e) => setPaidAtLabel(e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white"
                          />
                          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#00E5FF]/40 bg-[#020617] p-6 text-center text-xs text-slate-300 hover:border-[#00E5FF]">
                            <Upload className="mb-2 h-6 w-6 text-[#00E5FF]" />
                            {receiptFile ? receiptFile.name : "Select Screenshot (PNG, JPG, JPEG, or WEBP · max 5 MB)"}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                            />
                          </label>
                          <button
                            type="submit"
                            disabled={busy}
                            className="nm-glow-btn flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"
                          >
                            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                            Submit Payment for Verification
                          </button>
                        </form>
                      )}
                    </div>
                  </div>

                  {data.submissions.length > 0 && (
                    <div className="nm-glass rounded-2xl p-6 space-y-3">
                      <h3 className="font-display text-base font-bold text-white">Submission History</h3>
                      {data.submissions.map((s) => {
                        const badge = formatPaymentBadge(s.verification_status);
                        return (
                          <div key={String(s.id)} className="rounded-xl border border-slate-800 bg-[#020617] p-4 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-code font-bold text-[#00E5FF]">
                                {s.transaction_ref} · ₹{s.amount_claimed}
                              </span>
                              <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </div>
                            <div className="mt-1 text-slate-400">
                              Submitted: {new Date(s.created_at).toLocaleString("en-IN")}
                            </div>
                            {s.rejection_reason && (
                              <div className="mt-2 rounded border border-rose-500/30 bg-rose-500/10 p-2 text-rose-200">
                                Admin Reason: {s.rejection_reason}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
                );
              })()}
            </div>
          )}

          {/* REGISTRATION STATUS */}
          {tab === "status" && (
            <div className="nm-glass rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                {data.registration?.review_status === "approved" ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                ) : data.registration?.review_status === "declined" ? (
                  <XCircle className="h-7 w-7 text-rose-400" />
                ) : (
                  <Clock className="h-7 w-7 text-amber-400" />
                )}
                <div>
                  <div className="font-code text-[10px] uppercase tracking-widest text-[#00E5FF]">
                    Current Status
                  </div>
                  <h2 className="font-display text-xl font-bold text-white">{statusInfo.label}</h2>
                </div>
              </div>
              {data.registration?.review_reason && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
                  Reason: {data.registration.review_reason}
                </div>
              )}
              <p className="text-xs text-slate-400">
                Payment verification and final administrator registration approval are tracked independently.
                Your registration shows <strong>Confirmed</strong> only after explicit administrator approval.
              </p>
            </div>
          )}

          {/* ANNOUNCEMENTS */}
          {tab === "announcements" && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-white">Announcements</h2>
              {data.announcements.length === 0 ? (
                <div className="nm-glass rounded-2xl p-8 text-center text-sm text-slate-400">
                  No announcements yet. Stay tuned for problem statement releases!
                </div>
              ) : (
                data.announcements.map((a) => (
                  <article key={String(a.id)} className="nm-glass rounded-2xl p-5">
                    <div className="font-code text-[10px] uppercase tracking-wider text-[#00E5FF]">
                      {a.priority}{a.pinned ? " · PINNED" : ""}
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-white">{a.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{a.body}</p>
                  </article>
                ))
              )}
            </div>
          )}

          {/* PROFILE */}
          {tab === "profile" && (
            <form onSubmit={handleProfileSave} className="nm-glass max-w-xl rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-white">Profile Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-300">Email (read-only)</label>
                <input disabled value={data.user.email} className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5 text-sm text-slate-400" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">Full Name</label>
                <input required value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">Phone</label>
                <input required value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">College</label>
                <input required value={profile.college} onChange={(e) => setProfile({ ...profile, college: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="nm-glow-btn rounded-xl px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"
              >
                Save Profile
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
