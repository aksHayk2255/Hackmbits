"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const LIGHT_MOTES = [
  { left: "18%", top: "68%", size: 4, delay: "0s", dur: "3.2s" },
  { left: "28%", top: "38%", size: 3, delay: "0.7s", dur: "3.6s" },
  { left: "38%", top: "74%", size: 5, delay: "1.2s", dur: "3.1s" },
  { left: "50%", top: "24%", size: 3, delay: "0.3s", dur: "3.8s" },
  { left: "62%", top: "70%", size: 4, delay: "0.9s", dur: "3.4s" },
  { left: "72%", top: "34%", size: 5, delay: "0.2s", dur: "3.5s" },
  { left: "80%", top: "64%", size: 3, delay: "1.5s", dur: "3.0s" },
  { left: "22%", top: "52%", size: 3, delay: "1.8s", dur: "3.7s" },
  { left: "68%", top: "54%", size: 4, delay: "1.1s", dur: "3.3s" },
  { left: "44%", top: "82%", size: 3, delay: "0.5s", dur: "3.6s" },
];

/**
 * Rich, unhurried 2-stage cinematic intro splash (zero text):
 *   1. Official HACKMBITS wordmark emerges with neon aura, orbiting ring & light motes (~2.2s).
 *   2. Official IEDC MBITS logo emerges with matching dual-tone glow & orbiting ring (~2.1s).
 *   3. Smooth fade/zoom directly into the homepage (~0.6s).
 *
 * Skips /admin* routes, honors prefers-reduced-motion, and dismisses instantly on click or Escape.
 */
export function HackMbitsPreloader() {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith("/admin");

  const [stage, setStage] = useState<"hackmbits" | "iedc" | "exit" | "done">(
    isAdminRoute ? "done" : "hackmbits"
  );

  useEffect(() => {
    if (isAdminRoute) {
      setStage("done");
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setStage("done");
      return;
    }

    // Preload IEDC logo immediately so Stage 2 appears crisp with zero flash
    const preload = new Image();
    preload.src = "/branding/iedc-mbits-logo.png";

    const toIedcTimer = window.setTimeout(() => {
      setStage("iedc");
    }, 2200);

    const toExitTimer = window.setTimeout(() => {
      setStage("exit");
    }, 4300);

    const toDoneTimer = window.setTimeout(() => {
      setStage("done");
    }, 4950);

    const dismiss = () => {
      setStage("exit");
      window.setTimeout(() => setStage("done"), 350);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(toIedcTimer);
      window.clearTimeout(toExitTimer);
      window.clearTimeout(toDoneTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isAdminRoute]);

  if (stage === "done") return null;

  const isIedc = stage === "iedc" || stage === "exit";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="HACKMBITS 2027"
      onClick={() => {
        setStage("exit");
        window.setTimeout(() => setStage("done"), 350);
      }}
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#020617] px-6 transition-all duration-700 ease-out ${
        stage === "exit"
          ? "pointer-events-none scale-[1.03] opacity-0"
          : "scale-100 opacity-100"
      }`}
    >
      {/* Faint background depth grid */}
      <div
        aria-hidden="true"
        className="nm-grid-bg pointer-events-none absolute inset-0 opacity-70"
      />

      {/* Soft radial vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_25%,rgba(2,6,23,0.92)_85%)]"
      />

      {/* Shifting dual ambient auroras */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-[340px] w-[340px] rounded-full blur-[120px] transition-all duration-1000 sm:h-[460px] sm:w-[460px] ${
          isIedc
            ? "-translate-x-12 -translate-y-8 bg-[#ec4899]/24"
            : "-translate-x-10 -translate-y-10 bg-[#0057FF]/34"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-[300px] w-[300px] rounded-full blur-[110px] transition-all duration-1000 sm:h-[420px] sm:w-[420px] ${
          isIedc
            ? "translate-x-12 translate-y-8 bg-[#00E5FF]/24"
            : "translate-x-10 translate-y-10 bg-[#00E5FF]/24"
        }`}
      />

      {/* Subtle floating light motes */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {LIGHT_MOTES.map((m, i) => (
          <span
            key={i}
            style={{
              left: m.left,
              top: m.top,
              width: m.size,
              height: m.size,
              animationDelay: m.delay,
              animationDuration: m.dur,
            }}
            className={`nm-loader-mote absolute rounded-full transition-colors duration-1000 ${
              isIedc
                ? i % 2 === 0
                  ? "bg-[#ec4899]/80 shadow-[0_0_12px_rgba(236,72,153,0.9)]"
                  : "bg-[#00E5FF]/80 shadow-[0_0_12px_rgba(0,229,255,0.9)]"
                : "bg-[#00E5FF]/80 shadow-[0_0_12px_rgba(0,229,255,0.9)]"
            }`}
          />
        ))}
      </div>

      {/* Central stage with orbiting gradient halo & expanding pulse ring */}
      <div className="relative flex h-[280px] w-[280px] items-center justify-center sm:h-[360px] sm:w-[360px]">
        {/* Expanding ambient pulse ring */}
        <div
          aria-hidden="true"
          className={`nm-loader-ring-pulse pointer-events-none absolute inset-6 rounded-full border transition-colors duration-700 ${
            isIedc ? "border-[#ec4899]/35" : "border-[#00E5FF]/35"
          }`}
        />

        {/* Delicate rotating conic light halo */}
        <div
          aria-hidden="true"
          className="nm-loader-orbit pointer-events-none absolute inset-0 rounded-full p-[1.5px] opacity-75"
          style={{
            background: isIedc
              ? "conic-gradient(from 0deg, transparent 0deg, rgba(0,229,255,0.65) 90deg, transparent 170deg, rgba(236,72,153,0.65) 265deg, transparent 360deg)"
              : "conic-gradient(from 0deg, transparent 0deg, rgba(0,229,255,0.7) 100deg, transparent 190deg, rgba(0,87,255,0.65) 290deg, transparent 360deg)",
            WebkitMask:
              "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            WebkitMaskComposite: "xor",
            maskComposite: "exclude",
          }}
        />

        {/* Stage 1: HACKMBITS Official Wordmark */}
        {stage === "hackmbits" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/branding/hackmbits-wordmark.png?v=2"
            alt="HACKMBITS 2027"
            width={480}
            height={185}
            className="nm-loader-logo relative h-auto w-full max-w-[230px] object-contain sm:max-w-[300px]"
          />
        )}

        {/* Stage 2: Official IEDC MBITS Logo */}
        {isIedc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/branding/iedc-mbits-logo.png"
            alt="IEDC MBITS"
            width={325}
            height={532}
            className="nm-loader-iedc relative h-44 w-auto object-contain sm:h-56"
          />
        )}
      </div>
    </div>
  );
}
