"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { HackMbitsLogo } from "@/components/HackMbitsLogo";
import { NeonNavbar } from "@/components/NeonNavbar";

export default function ParticipantSignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    college: "",
    password: "",
    confirm_password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const setField = (k: keyof typeof form, v: string) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/participant/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not create account.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while creating account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-white nm-grid-bg">
      <NeonNavbar />
      <main className="relative mx-auto flex max-w-lg flex-col px-4 py-12 sm:py-16">
        <div className="pointer-events-none absolute -top-10 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#0057FF]/25 blur-[110px]" />

        <div className="nm-glass relative rounded-2xl border border-[#00E5FF]/25 p-6 sm:p-8 shadow-2xl">
          <div className="mb-6">
            <HackMbitsLogo size="sm" subtitle="Team Leader Registration" />
            <h1 className="mt-4 font-display text-2xl font-extrabold text-white">
              Create Team Leader Account
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Only the team leader needs an account. You will add up to 3 teammates inside your dashboard (₹200/participant).
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="su-name" className="block text-xs font-semibold text-slate-300">
                Full Name *
              </label>
              <input
                id="su-name"
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setField("full_name", e.target.value)}
                placeholder="Your full name"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="su-email" className="block text-xs font-semibold text-slate-300">
                  Email Address *
                </label>
                <input
                  id="su-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setField("email", e.target.value)}
                  placeholder="you@college.edu"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="su-phone" className="block text-xs font-semibold text-slate-300">
                  Phone Number *
                </label>
                <input
                  id="su-phone"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                  placeholder="10-digit mobile"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="su-college" className="block text-xs font-semibold text-slate-300">
                College Name *
              </label>
              <input
                id="su-college"
                type="text"
                required
                value={form.college}
                onChange={(e) => setField("college", e.target.value)}
                placeholder="Your institution"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="su-pw" className="block text-xs font-semibold text-slate-300">
                  Password *
                </label>
                <input
                  id="su-pw"
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setField("password", e.target.value)}
                  placeholder="Min. 8 characters"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="su-cpw" className="block text-xs font-semibold text-slate-300">
                  Confirm Password *
                </label>
                <input
                  id="su-cpw"
                  type="password"
                  required
                  minLength={8}
                  value={form.confirm_password}
                  onChange={(e) => setField("confirm_password", e.target.value)}
                  placeholder="Repeat password"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="nm-glow-btn mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold uppercase tracking-wider text-white disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Account &amp; Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-400">
            Already have a Team Leader account?{" "}
            <Link href="/login" className="font-semibold text-[#00E5FF] hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
