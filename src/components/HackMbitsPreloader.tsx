"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Clean 2-stage intro splash for the public website (zero text):
 *   1. Official HACKMBITS wordmark pops in with a slight neon glow.
 *   2. Official IEDC MBITS logo pops in smoothly.
 *   3. Smoothly reveals the main page.
 *
 * Skips /admin* routes, honors prefers-reduced-motion, and can be dismissed
 * instantly on click or Escape.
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
    }, 1200);

    const toExitTimer = window.setTimeout(() => {
      setStage("exit");
    }, 2450);

    const toDoneTimer = window.setTimeout(() => {
      setStage("done");
    }, 2950);

    const dismiss = () => {
      setStage("exit");
      window.setTimeout(() => setStage("done"), 300);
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

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="HACKMBITS 2027"
      onClick={() => {
        setStage("exit");
        window.setTimeout(() => setStage("done"), 300);
      }}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#020617] px-6 transition-opacity duration-500 ${
        stage === "exit" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-64 w-64 rounded-full blur-[110px] transition-colors duration-700 ${
          stage === "iedc" ? "bg-[#00E5FF]/15" : "bg-[#0057FF]/25"
        }`}
      />

      {stage === "hackmbits" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/branding/hackmbits-wordmark.png?v=2"
          alt="HACKMBITS 2027"
          width={480}
          height={185}
          className="nm-loader-logo relative h-auto w-full max-w-[260px] object-contain sm:max-w-[360px]"
        />
      )}

      {(stage === "iedc" || stage === "exit") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/branding/iedc-mbits-logo.png"
          alt="IEDC MBITS"
          width={325}
          height={532}
          className="nm-loader-iedc relative h-40 w-auto object-contain sm:h-52"
        />
      )}
    </div>
  );
}
