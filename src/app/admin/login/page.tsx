"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Loader2, AlertCircle } from "lucide-react";
import { HackMbitsLogo } from "@/components/HackMbitsLogo";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/admin/auth/setup")
      .then((r) => r.json())
      .then((data) => {
        if (data.setupRequired) {
          router.replace("/admin/setup");
        }
      })
      .catch(() => {});
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#020617] nm-grid-bg px-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/3 h-80 w-80 rounded-full bg-[#0057FF]/25 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-[#00E5FF]/15 blur-[120px]"
      />

      <div className="nm-glass relative w-full max-w-md rounded-2xl p-8 shadow-[0_0_60px_rgba(0,87,255,0.2)]">
        <div className="flex flex-col items-center text-center">
          <HackMbitsLogo size="md" subtitle="ADMIN CONSOLE" />
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#00E5FF]/25 bg-[#0057FF]/15 px-3 py-1 font-code text-[10px] uppercase tracking-[0.2em] text-[#00E5FF]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Authorized Organizers Only
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-300">
              Email Address
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@mbits.ac.in"
              className="mt-1.5 w-full rounded-xl border border-[#00E5FF]/20 bg-[#020617]/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25"
            />
          </div>
          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-300">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#00E5FF]/20 bg-[#020617]/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="nm-glow-btn flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign In to Console
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-400">
          <Link href="/" className="transition hover:text-[#00E5FF]">
            ← Back to HACKMBITS 2027 website
          </Link>
        </div>
      </div>
    </div>
  );
}
