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

const WARP_RAYS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

/**
 * 2-stage cinematic intro splash (zero text):
 *   1. Stage 1 — Neon Portal opens with spinning vortex rings, shockwave,
 *      warp streaks & flare as the official HACKMBITS logo launches through it (~2.55s).
 *   2. Stage 2 — Official IEDC MBITS logo (unchanged smooth reveal, ~2.1s).
 *   3. Smooth fade/zoom into the homepage (~0.65s).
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
    }, 2550);

    const toExitTimer = window.setTimeout(() => {
      setStage("exit");
    }, 4650);

    const toDoneTimer = window.setTimeout(() => {
      setStage("done");
    }, 5300);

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
            : "-translate-x-10 -translate-y-10 bg-[#0057FF]/38"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-[300px] w-[300px] rounded-full blur-[110px] transition-all duration-1000 sm:h-[420px] sm:w-[420px] ${
          isIedc
            ? "translate-x-12 translate-y-8 bg-[#00E5FF]/24"
            : "translate-x-10 translate-y-10 bg-[#00E5FF]/28"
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

      {/* STAGE 1 — FUTURISTIC NEON PORTAL (HACKMBITS LOGO ONLY) */}
      {stage === "hackmbits" && (
        <div className="relative flex h-[300px] w-[300px] items-center justify-center sm:h-[400px] sm:w-[400px]">
          {/* Horizontal anamorphic flare streak as portal rips open */}
          <div
            aria-hidden="true"
            className="nm-portal-flare pointer-events-none absolute h-[2px] w-[140vw] bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent shadow-[0_0_24px_rgba(0,229,255,0.95)]"
          />

          {/* Bright cyan core flash inside portal */}
          <div
            aria-hidden="true"
            className="nm-portal-core-flash pointer-events-none absolute h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(224,250,255,0.85)_0%,rgba(0,229,255,0.5)_35%,rgba(0,87,255,0.2)_65%,transparent_100%)] blur-xl sm:h-60 sm:w-60"
          />

          {/* Expanding energy shockwave ring */}
          <div
            aria-hidden="true"
            className="nm-portal-shockwave pointer-events-none absolute h-52 w-52 rounded-full border-2 border-[#00E5FF]/75 shadow-[0_0_30px_rgba(0,229,255,0.65)] sm:h-68 sm:w-68"
          />

          {/* Radial warp speed streaks flying outward from portal */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {WARP_RAYS.map((deg) => (
              <span
                key={deg}
                style={{ "--ray-angle": `${deg}deg` } as React.CSSProperties}
                className="nm-portal-warp-ray absolute h-[2px] w-14 rounded-full bg-gradient-to-r from-transparent via-[#00E5FF] to-white shadow-[0_0_10px_#00E5FF]"
              />
            ))}
          </div>

          {/* Neon Portal Vortex Frame — opens vertically then expands */}
          <div
            aria-hidden="true"
            className="nm-portal-open pointer-events-none absolute inset-2 flex items-center justify-center"
          >
            {/* Outer segmented energy ring */}
            <div
              className="nm-loader-orbit absolute inset-0 rounded-full p-[2.5px] opacity-95 shadow-[0_0_40px_rgba(0,229,255,0.35),inset_0_0_40px_rgba(0,87,255,0.35)]"
              style={{
                background:
                  "conic-gradient(from 0deg, #00E5FF 0deg, rgba(0,87,255,0.2) 55deg, #0057FF 110deg, transparent 155deg, #7de8ff 200deg, #0057FF 260deg, transparent 315deg, #00E5FF 360deg)",
                WebkitMask:
                  "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                WebkitMaskComposite: "xor",
                maskComposite: "exclude",
              }}
            />

            {/* Counter-rotating inner plasma ring */}
            <div
              className="nm-portal-spin-rev absolute inset-5 rounded-full p-[2px] opacity-90"
              style={{
                background:
                  "conic-gradient(from 120deg, transparent 0deg, #00E5FF 65deg, rgba(224,250,255,0.95) 90deg, transparent 140deg, #0057FF 220deg, #00E5FF 290deg, transparent 360deg)",
                WebkitMask:
                  "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                WebkitMaskComposite: "xor",
                maskComposite: "exclude",
              }}
            />

            {/* Inner dark portal depth disk */}
            <div className="absolute inset-8 rounded-full bg-[radial-gradient(circle,rgba(0,87,255,0.22)_0%,rgba(2,6,23,0.68)_65%,transparent_100%)]" />
          </div>

          {/* HACKMBITS Official Wordmark warping forward out of the portal */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/branding/hackmbits-wordmark.png?v=2"
            alt="HACKMBITS 2027"
            width={480}
            height={185}
            className="nm-loader-logo relative h-auto w-full max-w-[230px] object-contain sm:max-w-[310px]"
          />
        </div>
      )}

      {/* STAGE 2 — OFFICIAL IEDC MBITS LOGO (UNCHANGED) */}
      {isIedc && (
        <div className="relative flex h-[280px] w-[280px] items-center justify-center sm:h-[360px] sm:w-[360px]">
          {/* Expanding ambient pulse ring */}
          <div
            aria-hidden="true"
            className="nm-loader-ring-pulse pointer-events-none absolute inset-6 rounded-full border border-[#ec4899]/35"
          />

          {/* Delicate rotating conic light halo */}
          <div
            aria-hidden="true"
            className="nm-loader-orbit pointer-events-none absolute inset-0 rounded-full p-[1.5px] opacity-75"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg, rgba(0,229,255,0.65) 90deg, transparent 170deg, rgba(236,72,153,0.65) 265deg, transparent 360deg)",
              WebkitMask:
                "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
            }}
          />

          {/* Official IEDC MBITS Logo with "Powered By" caption */}
          <div className="nm-loader-iedc relative flex flex-col items-center gap-3">
            <span className="font-display text-[11px] font-semibold uppercase tracking-[0.32em] text-slate-300/90 sm:text-xs">
              Powered By
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/branding/iedc-mbits-logo.png"
              alt="IEDC MBITS"
              width={325}
              height={532}
              className="h-36 w-auto object-contain sm:h-48"
            />
          </div>
        </div>
      )}
    </div>
  );
}
