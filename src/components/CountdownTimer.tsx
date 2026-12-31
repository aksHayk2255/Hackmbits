"use client";

import React, { useEffect, useState } from "react";

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  phase: "upcoming" | "live" | "ended";
}

function computeTimeLeft(targetIso: string, endIso: string): TimeLeft {
  const now = Date.now();
  const start = new Date(targetIso).getTime();
  const end = new Date(endIso).getTime();

  if (Number.isNaN(start)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, phase: "upcoming" };
  }
  if (now >= end) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, phase: "ended" };
  }
  if (now >= start) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, phase: "live" };
  }
  const diff = start - now;
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    phase: "upcoming",
  };
}

export function CountdownTimer({
  targetIso = "2027-01-15T18:30:00+05:30",
  endIso = "2027-01-16T11:00:00+05:30",
  compact = false,
}: {
  targetIso?: string;
  endIso?: string;
  compact?: boolean;
}) {
  const [time, setTime] = useState<TimeLeft | null>(null);

  useEffect(() => {
    setTime(computeTimeLeft(targetIso, endIso));
    const id = window.setInterval(() => {
      setTime(computeTimeLeft(targetIso, endIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetIso, endIso]);

  if (time?.phase === "live") {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/50 bg-[#00E5FF]/10 px-4 py-2 font-code text-xs font-bold uppercase tracking-widest text-[#00E5FF]">
        <span className="h-2 w-2 animate-ping rounded-full bg-[#00E5FF]" />
        Live Build Mode
      </div>
    );
  }
  if (time?.phase === "ended") {
    return (
      <div className="inline-flex items-center rounded-full border border-slate-700 bg-slate-900/80 px-4 py-2 font-code text-xs font-semibold uppercase tracking-widest text-slate-300">
        Hackathon Concluded
      </div>
    );
  }

  const units = [
    { label: "Days", val: time ? String(time.days).padStart(2, "0") : "--" },
    { label: "Hours", val: time ? String(time.hours).padStart(2, "0") : "--" },
    { label: "Mins", val: time ? String(time.minutes).padStart(2, "0") : "--" },
    { label: "Secs", val: time ? String(time.seconds).padStart(2, "0") : "--" },
  ];

  return (
    <div
      aria-label="Countdown to HACKMBITS 2027 start"
      className={`inline-grid grid-cols-4 ${compact ? "gap-2" : "gap-2.5 sm:gap-3.5"}`}
    >
      {units.map((u) => (
        <div
          key={u.label}
          className={`nm-glass rounded-xl border border-[#00E5FF]/25 text-center ${
            compact ? "min-w-[58px] px-2.5 py-2" : "min-w-[68px] sm:min-w-[82px] px-3 py-3"
          }`}
        >
          <div
            className={`font-code font-bold tabular-nums text-white ${
              compact ? "text-lg" : "text-2xl sm:text-3xl"
            }`}
          >
            {u.val}
          </div>
          <div className="mt-0.5 font-code text-[9px] font-semibold uppercase tracking-[0.18em] text-[#00E5FF]/80">
            {u.label}
          </div>
        </div>
      ))}
    </div>
  );
}
