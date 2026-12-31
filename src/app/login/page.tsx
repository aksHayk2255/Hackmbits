"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { HackMbitsLogo } from "@/components/HackMbitsLogo";
import { NeonNavbar } from "@/components/NeonNavbar";

export default function ParticipantLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/participant/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid email or password.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while logging in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-white nm-grid-bg">
      <NeonNavbar />
      <main className="relative mx-auto flex max-w-md flex-col px-4 py-16 sm:py-24">
        <div className="pointer-events-none absolute -top-10 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#00E5FF]/15 blur-[110px]" />

        <div className="nm-glass relative rounded-2xl border border-[#00E5FF]/25 p-6 sm:p-8 shadow-2xl">
          <div className="mb-6">
            <HackMbitsLogo size="sm" subtitle="Participant Portal" />
            <h1 className="mt-4 font-display text-2xl font-extrabold text-white">
              Welcome Back
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Sign in as a Team Leader to manage your team, upload payment proof, and track your status.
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
              <label htmlFor="li-email" className="block text-xs font-semibold text-slate-300">
                Email Address
              </label>
              <input
                id="li-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="li-pw" className="block text-xs font-semibold text-slate-300">
                Password
              </label>
              <input
                id="li-pw"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="nm-glow-btn mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold uppercase tracking-wider text-white disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Login to Dashboard
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 space-y-2 text-center text-xs text-slate-400">
            <p>
              New to HACKMBITS 2027?{" "}
              <Link href="/signup" className="font-semibold text-[#00E5FF] hover:underline">
                Create account
              </Link>
            </p>
            <p>
              Just want to check a code?{" "}
              <Link href="/status" className="underline hover:text-white">
                Track registration status
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
