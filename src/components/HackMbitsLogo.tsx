import React from "react";

/**
 * Official HACKMBITS logo wordmark (original shape/text preserved verbatim).
 * Enhanced with clean alpha transparency, tight auto-crop, and Neon Midnight
 * (#00E5FF / #0057FF) color alignment for crisp rendering on dark navy surfaces.
 */
export function HackMbitsLogo({
  size = "md",
  subtitle,
}: {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
}) {
  const heightCls =
    size === "lg" ? "h-16" : size === "sm" ? "h-9 sm:h-10" : "h-12";

  return (
    <span className="inline-flex flex-col items-start leading-none select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/branding/hackmbits-wordmark.png?v=2"
        alt="HACKMBITS — Build. Innovate. Disrupt."
        className={`${heightCls} w-auto object-contain [filter:contrast(1.06)_saturate(1.12)_drop-shadow(0_0_10px_rgba(0,229,255,0.28))]`}
      />
      {subtitle && (
        <span className="mt-1 block truncate font-code text-[9px] font-medium uppercase tracking-[0.18em] text-slate-400">
          {subtitle}
        </span>
      )}
    </span>
  );
}
