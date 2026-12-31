"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Sleek Neon Midnight intro preloader shown briefly when entering the public site.
 * - Uses the official enhanced HACKMBITS wordmark logo.
 * - Skips admin routes (/admin*) so organizer workflows stay instant.
 * - Respects prefers-reduced-motion and allows instant click/Escape dismiss.
 */
export function HackMbitsPreloader() {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith("/admin");

  const [visible, setVisible] = useState(!isAdminRoute);
  const [exiting, setExiting] = useState(false);
  const [statusText, setStatusText] = useState("compiling hackmbits_2027 ...");

  useEffect(() => {
    if (isAdminRoute) {
      setVisible(false);
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setVisible(false);
      return;
    }

    const readyTimer = window.setTimeout(() => {
      setStatusText("arena ready.");
    }, 900);

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, 1220);

    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, 1680);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExiting(true);
        window.setTimeout(() => setVisible(false), 300);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(readyTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isAdminRoute]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading HACKMBITS 2027"
      onClick={() => {
        setExiting(true);
        window.setTimeout(() => setVisible(false), 300);
      }}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#020617] nm-grid-bg px-6 transition-opacity duration-500 ${
        exiting ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Ambient Neon Midnight glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-72 w-72 rounded-full bg-[#0057FF]/30 blur-[110px] nm-pulse-glow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-48 w-48 rounded-full bg-[#00E5FF]/20 blur-[90px] nm-pulse-glow"
      />

      {/* Official Logo Reveal */}
      <div className="relative flex flex-col items-center gap-7">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 rounded-full border border-[#00E5FF]/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-12 rounded-full border border-[#0057FF]/15 animate-ping [animation-duration:2.2s]"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/branding/hackmbits-wordmark.png?v=2"
            alt="HACKMBITS 2027"
            className="nm-loader-logo relative h-20 w-auto object-contain sm:h-28"
          />
        </div>

        {/* Minimal Neon Progress Bar */}
        <div className="w-56 sm:w-64">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#04122E] ring-1 ring-[#00E5FF]/20">
            <div className="nm-loader-bar h-full rounded-full bg-gradient-to-r from-[#0057FF] via-[#00a2ff] to-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.85)]" />
          </div>
          <div className="mt-3 flex items-center justify-between font-code text-[10px] uppercase tracking-[0.2em] text-slate-400">
            <span className="text-[#00E5FF]">&gt; {statusText}</span>
            <span>2027</span>
          </div>
        </div>
      </div>
    </div>
  );
}
