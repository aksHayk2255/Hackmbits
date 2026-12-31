"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Megaphone,
  UserCog,
  LogOut,
  Plus,
  Trash2,
  Loader2,
  Upload,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Copy,
  Menu,
  X,
  Pencil,
  Lock,
} from "lucide-react";
import { HackMbitsLogo } from "./HackMbitsLogo";
import {
  verifyPaymentScreenshotInBrowser,
  type PaymentScreenshotCheckResult,
} from "@/lib/payment-screenshot-check";

type Tab = "overview" | "team" | "payment" | "announcements" | "profile";

interface DashboardPayload {
  user: { id: string | number; full_name: string; email: string; phone: string; college: string };
  config: {
    eventName: string;
    editionLabel: string;
    dateLabel: string;
    venue: string;
    eventStartIso: string;
    feePerTeam: number;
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

function normalizeCourse(raw: string | undefined): "B.Tech" | "MCA" | "BCA" {
  if (raw === "MCA" || raw === "BCA") return raw;
  return "B.Tech";
}

function deriveStatusLabel(data: DashboardPayload): { label: string; color: string } {
  if (!data.registration) {
    return { label: "Not Registered", color: "text-slate-300 border-slate-700 bg-slate-900/70" };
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Team create / edit draft
  const [editingTeam, setEditingTeam] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [leaderCourse, setLeaderCourse] = useState<"B.Tech" | "MCA" | "BCA">("B.Tech");
  const [extras, setExtras] = useState<ExtraMemberDraft[]>([]);

  // Payment upload draft
  const [txRef, setTxRef] = useState("");
  const [payerName, setPayerName] = useState("");
  const [paidAtLabel, setPaidAtLabel] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [scanState, setScanState] = useState<"idle" | "scanning" | "valid" | "invalid">("idle");
  const [scanResult, setScanResult] = useState<PaymentScreenshotCheckResult | null>(null);
  const [scanSeq, setScanSeq] = useState(0);
  const [copiedUpi, setCopiedUpi] = useState(false);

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

  const handleTabSelect = (next: Tab) => {
    setTab(next);
    setMobileMenuOpen(false);
    setToast(null);
  };

  const handleLogout = async () => {
    await fetch("/api/participant/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const handleCopyUpi = async (upiId: string) => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const startEditingTeam = () => {
    if (!data?.team) return;
    const leader = data.members.find((m) => m.role === "leader");
    const rest = data.members.filter((m) => m.role !== "leader");
    setTeamName(data.team.name);
    setLeaderCourse(normalizeCourse(leader?.department));
    setExtras(
      rest.map((m) => ({
        full_name: m.full_name,
        email: m.email,
        phone: m.phone,
        college: m.institution,
        course: normalizeCourse(m.department),
      }))
    );
    setEditingTeam(true);
    setToast(null);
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
        text: `Team registered (${json.registration_code}). Total fee: ₹${json.amount_due}.`,
      });
      await load();
      setTab(json.amount_due > 0 ? "payment" : "overview");
    } catch {
      setToast({ type: "err", text: "Network error while creating team." });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
    setBusy(true);
    try {
      const res = await fetch("/api/participant/team", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_name: teamName,
          leader_course: leaderCourse,
          additional_members: extras,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error || "Could not update team." });
        return;
      }
      setEditingTeam(false);
      setToast({
        type: "ok",
        text: `Team updated. Total registration fee: ₹${json.amount_due} (${json.member_count} participant${json.member_count > 1 ? "s" : ""}).`,
      });
      await load();
    } catch {
      setToast({ type: "err", text: "Network error while updating team." });
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptSelect = async (f: File | null) => {
    setReceiptFile(f);
    setScanResult(null);
    setToast(null);
    const nextSeq = scanSeq + 1;
    setScanSeq(nextSeq);
    if (!f) {
      setScanState("idle");
      return;
    }
    setScanState("scanning");
    const expected = data?.registration?.amount_due || 800;
    const res = await verifyPaymentScreenshotInBrowser(f, expected);
    setScanSeq((curr) => {
      if (curr !== nextSeq) return curr;
      setScanResult(res);
      setScanState(res.isValid ? "valid" : "invalid");
      if (res.transactionId) {
        setTxRef(res.transactionId);
      }
      return curr;
    });
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.registration || !receiptFile) {
      setToast({ type: "err", text: "Please select a payment screenshot (PNG, JPG, JPEG, or WEBP)." });
      return;
    }
    if (scanState === "scanning") {
      setToast({ type: "err", text: "Please wait while we verify your payment screenshot." });
      return;
    }
    if (scanState === "invalid") {
      setToast({
        type: "err",
        text:
          scanResult?.reason ||
          `Please upload a valid ₹${data.registration.amount_due || 800} payment screenshot showing the amount or Transaction / UTR ID.`,
      });
      return;
    }
    setToast(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("registration_code", data.registration.registration_code);
      fd.append("leader_email", data.user.email);
      fd.append("method", "upi");
      if (txRef.trim()) fd.append("transaction_ref", txRef.trim());
      fd.append("amount_claimed", String(data.registration.amount_due));
      fd.append("payer_name", payerName.trim());
      fd.append("paid_at_label", paidAtLabel.trim());
      fd.append("screenshot", receiptFile);

      const res = await fetch("/api/public/payments/submit", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error || "Could not submit payment screenshot." });
        return;
      }
      setTxRef("");
      setReceiptFile(null);
      setScanState("idle");
      setScanResult(null);
      setToast({
        type: "ok",
        text: "PAYMENT SUBMITTED SUCCESSFULLY — Your payment is awaiting administrator verification.",
      });
      await load();
    } catch {
      setToast({ type: "err", text: "Network error while uploading screenshot." });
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
        Loading dashboard...
      </div>
    );
  }

  const feePerTeam = data.config.feePerTeam ?? 800;
  const totalDraftCount = 1 + extras.length;
  const calculatedDraftFee = feePerTeam;
  const statusInfo = deriveStatusLabel(data);
  const latestSub = data.submissions[0] ?? null;
  const latestPaymentStatus = latestSub?.verification_status ?? null;
  const canEditTeam =
    Boolean(data.team) &&
    data.registration?.review_status === "pending" &&
    latestPaymentStatus !== "pending" &&
    latestPaymentStatus !== "approved";

  const paymentSummaryLabel = !data.registration
    ? "—"
    : latestPaymentStatus === "approved"
    ? "Payment Approved"
    : latestPaymentStatus === "rejected"
    ? "Payment Rejected"
    : latestPaymentStatus === "flagged"
    ? "Re-upload Requested"
    : latestPaymentStatus === "pending"
    ? "Verification Pending"
    : "Pending Payment";

  const navItems: Array<{ key: Tab; label: string; icon: React.ElementType }> = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "team", label: "My Team", icon: Users },
    { key: "payment", label: "Payment", icon: CreditCard },
    { key: "announcements", label: "Announcements", icon: Megaphone },
    { key: "profile", label: "Profile", icon: UserCog },
  ];

  const renderTeamForm = (mode: "create" | "edit") => (
    <form
      onSubmit={mode === "create" ? handleCreateTeam : handleUpdateTeam}
      className="space-y-5"
    >
      <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-white">
            {mode === "create" ? "Create Team" : "Edit Team & Members"}
          </h2>
          {mode === "edit" && (
            <button
              type="button"
              onClick={() => setEditingTeam(false)}
              className="text-xs font-medium text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-300">Team Name *</label>
            <input
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Enter team name"
              className="mt-1 w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Your Course *</label>
            <select
              value={leaderCourse}
              onChange={(e) => setLeaderCourse(e.target.value as "B.Tech" | "MCA" | "BCA")}
              className="mt-1 w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
            >
              <option value="B.Tech">B.Tech</option>
              <option value="MCA">MCA</option>
              <option value="BCA">BCA</option>
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-[#00E5FF]/20 bg-[#0057FF]/10 px-4 py-3 text-xs">
          <span className="font-code text-[10px] font-bold uppercase tracking-wider text-[#00E5FF]">
            Member 1 · Team Leader
          </span>
          <div className="mt-0.5 font-medium text-white">
            {data.user.full_name} · {data.user.email}
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-200">
              Teammates ({extras.length} / 3)
            </div>
            {extras.length < 3 && (
              <button
                type="button"
                onClick={addExtra}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Teammate
              </button>
            )}
          </div>

          {extras.map((m, idx) => (
            <div key={idx} className="rounded-xl border border-slate-800 bg-[#020617]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-code text-[11px] font-semibold text-[#00E5FF]">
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
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#00E5FF]/25 bg-[#04122E]/70 px-5 py-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Total Registration Fee
          </div>
          <div className="font-display text-2xl font-extrabold text-white">
            ₹{calculatedDraftFee}{" "}
            <span className="font-code text-xs font-normal text-slate-400">
              (flat per team · {totalDraftCount} member{totalDraftCount > 1 ? "s" : ""})
            </span>
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="nm-glow-btn inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === "create" ? "Create Team" : "Save Changes"}
        </button>
      </div>
    </form>
  );

  return (
    <div className="flex min-h-screen bg-[#020617] text-white">
      {/* Desktop Sidebar — Strictly 5 items */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[#00E5FF]/15 bg-[#04122E]/80 lg:flex">
        <div className="border-b border-[#00E5FF]/15 px-5 py-4">
          <HackMbitsLogo size="sm" subtitle="Participant Portal" />
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Participant navigation">
          {navItems.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => handleTabSelect(key)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                tab === key
                  ? "bg-[#0057FF]/25 text-[#00E5FF] ring-1 ring-[#00E5FF]/40"
                  : "text-slate-300 hover:bg-slate-900/70 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </nav>
        <div className="space-y-2.5 border-t border-[#00E5FF]/15 p-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#020617]/80 px-3 py-2.5">
            <div className="truncate text-xs font-semibold text-white">{data.user.full_name}</div>
            <div className="truncate text-[11px] text-slate-400">{data.user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700/80 py-2 text-xs font-semibold text-slate-300 transition hover:border-rose-400/50 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header & Collapsible Menu */}
        <header className="sticky top-0 z-40 border-b border-[#00E5FF]/15 bg-[#04122E]/95 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <HackMbitsLogo size="sm" />
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#00E5FF]/30 bg-[#020617] text-[#00E5FF]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
          {mobileMenuOpen && (
            <nav
              aria-label="Mobile navigation"
              className="space-y-1 border-t border-[#00E5FF]/15 bg-[#020617] px-3 py-3"
            >
              {navItems.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTabSelect(key)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold ${
                    tab === key
                      ? "bg-[#0057FF]/30 text-[#00E5FF] ring-1 ring-[#00E5FF]/40"
                      : "text-slate-300 hover:bg-[#04122E]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 py-2 text-xs font-semibold text-rose-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </nav>
          )}
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 p-4 sm:p-8">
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

          {/* 1. OVERVIEW — Minimal & Clean */}
          {tab === "overview" && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white sm:text-3xl">
                  WELCOME, {data.user.full_name}
                </h1>
                <p className="mt-1 font-code text-xs uppercase tracking-[0.18em] text-[#00E5FF]">
                  HACKMBITS 2027 · 15–16 JANUARY 2027
                </p>
              </div>

              {/* Strictly 3 Compact Information Cards */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-5">
                  <div className="text-xs font-medium text-slate-400">Team Size</div>
                  <div className="mt-2 font-display text-2xl font-extrabold text-white">
                    {data.team ? `${data.members.length} / 4` : "0 / 4"}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-5">
                  <div className="text-xs font-medium text-slate-400">Total Registration Fee</div>
                  <div className="mt-2 font-display text-2xl font-extrabold text-white">
                    {data.registration ? `₹${data.registration.amount_due}` : `₹${feePerTeam}`}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-5">
                  <div className="text-xs font-medium text-slate-400">Registration Status</div>
                  <div className="mt-2">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusInfo.color}`}>
                      {statusInfo.label}
                    </span>
                  </div>
                </div>
              </div>

              {!data.team ? (
                <div className="rounded-2xl border border-[#00E5FF]/25 bg-[#04122E]/60 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Ready to register your team?
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      You are automatically counted as Member 1. Add up to 3 teammates.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTabSelect("team")}
                    className="nm-glow-btn rounded-xl px-6 py-3 text-xs font-bold uppercase tracking-wider text-white"
                  >
                    Create Team
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-slate-400">Team Name</div>
                      <h2 className="mt-0.5 font-display text-xl font-bold text-white">
                        {data.team.name}
                      </h2>
                    </div>
                    <code className="rounded-lg border border-[#00E5FF]/25 bg-[#020617] px-3 py-1 font-code text-xs text-[#00E5FF]">
                      {data.registration?.registration_code}
                    </code>
                  </div>

                  <div className="grid gap-4 text-xs sm:grid-cols-3">
                    <div>
                      <div className="text-slate-400">Members</div>
                      <div className="mt-1 font-semibold text-white">
                        {data.members.length} participant{data.members.length > 1 ? "s" : ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Payment Status</div>
                      <div className="mt-1 font-semibold text-white">{paymentSummaryLabel}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Total Fee</div>
                      <div className="mt-1 font-semibold text-[#00E5FF]">
                        ₹{data.registration?.amount_due ?? 0}
                      </div>
                    </div>
                  </div>

                  {data.registration?.review_reason && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                      Admin Note: {data.registration.review_reason}
                    </div>
                  )}

                  {latestSub?.rejection_reason && (
                    <div className="rounded-xl border border-orange-400/30 bg-orange-500/10 p-3 text-xs text-orange-100">
                      Payment Note: {latestSub.rejection_reason}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. MY TEAM (Team + Members Merged) */}
          {tab === "team" && (
            <div className="space-y-5">
              {!data.team ? (
                renderTeamForm("create")
              ) : editingTeam ? (
                renderTeamForm("edit")
              ) : (
                <>
                  <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-slate-400">
                          {data.team.team_code}
                        </div>
                        <h2 className="mt-0.5 font-display text-2xl font-bold text-white">
                          {data.team.name}
                        </h2>
                        <div className="mt-1 text-xs text-slate-400">
                          {data.members.length} / 4 members · Total Fee:{" "}
                          <span className="font-semibold text-[#00E5FF]">
                            ₹{data.registration?.amount_due ?? 0}
                          </span>
                        </div>
                      </div>
                      {canEditTeam ? (
                        <button
                          type="button"
                          onClick={startEditingTeam}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#0057FF]/15 px-3.5 py-2 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#0057FF]/30"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Team &amp; Members
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#020617] px-3 py-1 text-[11px] text-slate-400">
                          <Lock className="h-3 w-3" />
                          Locked during / after verification
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {data.members.map((m) => (
                      <div
                        key={String(m.id)}
                        className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-4 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-white">
                            {m.full_name}
                          </span>
                          <span className="rounded-full border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-2 py-0.5 font-code text-[10px] font-semibold uppercase text-[#00E5FF]">
                            {m.role}
                          </span>
                        </div>
                        <div className="text-slate-300">{m.email}</div>
                        <div className="font-code text-slate-400">{m.phone}</div>
                        <div className="text-slate-400">
                          {m.institution}
                          {m.department ? ` · ${m.department}` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 3. PAYMENT */}
          {tab === "payment" && (
            <div className="space-y-6">
              {!data.registration ? (
                <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-8 text-center">
                  <p className="text-sm text-slate-300">
                    Create your team first to unlock Google Pay / UPI payment.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleTabSelect("team")}
                    className="nm-glow-btn mt-4 rounded-xl px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
                  >
                    Create Team
                  </button>
                </div>
              ) : (() => {
                const canUpload =
                  !latestSub ||
                  latestPaymentStatus === "rejected" ||
                  latestPaymentStatus === "flagged";
                const isApproved =
                  latestPaymentStatus === "approved" ||
                  data.registration.status === "verified";
                const isPendingReview = latestPaymentStatus === "pending";

                return (
                  <>
                    <div className="grid gap-5 md:grid-cols-2">
                      {/* Left: QR & UPI Details */}
                      <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] uppercase tracking-wider text-slate-400">
                              Total Payable Amount
                            </div>
                            <div className="font-display text-3xl font-black text-white">
                              ₹{data.registration.amount_due}
                            </div>
                          </div>
                          <span className="font-code text-[11px] text-slate-400">
                            Flat per team
                          </span>
                        </div>

                        {data.paymentConfig?.qr_data_url && (
                          <div className="flex flex-col items-center rounded-xl bg-white p-4">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={data.paymentConfig.qr_data_url}
                              alt="Official Google Pay QR Code"
                              className="h-44 w-44 object-contain"
                            />
                            <div className="mt-2 text-[11px] font-medium text-slate-600">
                              {data.paymentConfig.qr_source === "generated"
                                ? `Dynamic UPI QR · ₹${data.registration.amount_due}`
                                : data.paymentConfig.qr_source === "uploaded"
                                ? "Official Google Pay QR"
                                : "Scan with Google Pay or any UPI app"}
                            </div>
                          </div>
                        )}

                        {data.paymentConfig?.upi_id && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#00E5FF]/20 bg-[#020617] px-3.5 py-2.5 text-xs">
                            <div className="min-w-0">
                              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                                UPI ID
                              </div>
                              <code className="block truncate font-code font-bold text-[#00E5FF]">
                                {data.paymentConfig.upi_id}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyUpi(data.paymentConfig!.upi_id)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#0057FF]/20 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0057FF]/35"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              {copiedUpi ? "Copied" : "Copy UPI ID"}
                            </button>
                          </div>
                        )}

                        {(!data.paymentConfig || data.paymentConfig.uses_placeholder_upi) && (
                          <div className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                            Official Google Pay / UPI details have not been configured yet.
                          </div>
                        )}
                      </div>

                      {/* Right: Screenshot Upload & Verification Status */}
                      <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-6 space-y-4">
                        <h2 className="font-display text-base font-bold text-white">
                          {latestPaymentStatus === "rejected" || latestPaymentStatus === "flagged"
                            ? "Re-upload Screenshot"
                            : "Payment Verification"}
                        </h2>

                        {isApproved && (
                          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-xs text-emerald-200">
                            <div className="flex items-center gap-2 font-bold text-emerald-300">
                              <CheckCircle2 className="h-4 w-4" />
                              Payment Approved
                            </div>
                            <p className="mt-1">Your payment has been verified and approved.</p>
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

                        {(latestPaymentStatus === "rejected" || latestPaymentStatus === "flagged") && (
                          <div
                            className={`rounded-xl border p-4 text-xs ${
                              latestPaymentStatus === "rejected"
                                ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
                                : "border-orange-400/40 bg-orange-500/15 text-orange-100"
                            }`}
                          >
                            <div className="font-bold uppercase tracking-wide">
                              {latestPaymentStatus === "rejected"
                                ? "Payment Rejected"
                                : "Re-upload Requested"}
                            </div>
                            {latestSub?.rejection_reason && (
                              <p className="mt-1">Reason: {latestSub.rejection_reason}</p>
                            )}
                          </div>
                        )}

                        {canUpload && (
                          <form onSubmit={handlePaymentSubmit} className="space-y-3">
                            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#00E5FF]/35 bg-[#020617] p-5 text-center text-xs text-slate-300 hover:border-[#00E5FF]">
                              <Upload className="mb-1.5 h-5 w-5 text-[#00E5FF]" />
                              {receiptFile
                                ? receiptFile.name
                                : "Upload Payment Screenshot (PNG, JPG, JPEG, WEBP)"}
                              <span className="mt-1 text-[11px] text-slate-500">
                                Automatically checks for ₹{data.registration.amount_due || 800} &amp; Transaction ID
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={(e) => handleReceiptSelect(e.target.files?.[0] || null)}
                              />
                            </label>

                            {scanState === "scanning" && (
                              <div className="flex items-center gap-2 rounded-xl border border-[#00E5FF]/30 bg-[#0057FF]/10 px-3.5 py-2.5 text-xs text-[#00E5FF]">
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                                Checking screenshot for ₹{data.registration.amount_due || 800} and Transaction ID...
                              </div>
                            )}
                            {scanState === "valid" && scanResult && (
                              <div className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                                <span>{scanResult.summary}</span>
                              </div>
                            )}
                            {scanState === "invalid" && scanResult && (
                              <div
                                role="alert"
                                className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
                              >
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                                <span>{scanResult.reason}</span>
                              </div>
                            )}

                            <input
                              placeholder="UTR / Transaction ID (auto-filled when detected)"
                              value={txRef}
                              onChange={(e) => setTxRef(e.target.value)}
                              className="w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2 text-xs text-white"
                            />
                            <input
                              placeholder="Payer Name (optional)"
                              value={payerName}
                              onChange={(e) => setPayerName(e.target.value)}
                              className="w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2 text-xs text-white"
                            />
                            <input
                              placeholder="Payment Date/Time (optional)"
                              value={paidAtLabel}
                              onChange={(e) => setPaidAtLabel(e.target.value)}
                              className="w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2 text-xs text-white"
                            />
                            <button
                              type="submit"
                              disabled={busy || scanState === "scanning" || scanState === "invalid"}
                              className="nm-glow-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider text-white disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {(busy || scanState === "scanning") && (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              )}
                              {scanState === "scanning" ? "Checking Screenshot..." : "Submit Payment"}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                    {data.submissions.length > 0 && (
                      <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-5 space-y-2.5">
                        <h3 className="font-display text-sm font-bold text-white">
                          Payment History
                        </h3>
                        {data.submissions.map((s) => {
                          const badge = formatPaymentBadge(s.verification_status);
                          return (
                            <div
                              key={String(s.id)}
                              className="rounded-xl border border-slate-800 bg-[#020617] p-3.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-code font-semibold text-white">
                                  ₹{s.amount_claimed} ·{" "}
                                  <span className="text-slate-400">
                                    {new Date(s.created_at).toLocaleString("en-IN")}
                                  </span>
                                </span>
                                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </div>
                              {s.rejection_reason && (
                                <p className="mt-2 text-rose-200">Reason: {s.rejection_reason}</p>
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

          {/* 4. ANNOUNCEMENTS */}
          {tab === "announcements" && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-white">Announcements</h2>
              {data.announcements.length === 0 ? (
                <div className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-8 text-center text-xs text-slate-400">
                  No announcements yet.
                </div>
              ) : (
                data.announcements.map((a) => (
                  <article
                    key={String(a.id)}
                    className="rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-5"
                  >
                    <div className="font-code text-[10px] uppercase tracking-wider text-[#00E5FF]">
                      {a.priority}
                      {a.pinned ? " · PINNED" : ""}
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-white">{a.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{a.body}</p>
                  </article>
                ))
              )}
            </div>
          )}

          {/* 5. PROFILE */}
          {tab === "profile" && (
            <form
              onSubmit={handleProfileSave}
              className="max-w-lg rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/60 p-6 space-y-4"
            >
              <h2 className="font-display text-xl font-bold text-white">Profile</h2>
              <div>
                <label className="block text-xs font-medium text-slate-300">Email</label>
                <input
                  disabled
                  value={data.user.email}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#020617]/70 px-3.5 py-2.5 text-sm text-slate-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Full Name</label>
                <input
                  required
                  value={profile.full_name}
                  onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Phone</label>
                <input
                  required
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">College</label>
                <input
                  required
                  value={profile.college}
                  onChange={(e) => setProfile({ ...profile, college: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-700/80 bg-[#020617] px-3.5 py-2.5 text-sm text-white"
                />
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
