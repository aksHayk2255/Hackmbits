"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

export function NeonFaqAccordion({
  items,
}: {
  items: Array<{ q: string; a: string }>;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const open = openIdx === idx;
        return (
          <div
            key={item.q}
            className={`nm-glass rounded-xl border transition ${
              open ? "border-[#00E5FF]/45 shadow-[0_0_24px_rgba(0,87,255,0.18)]" : "border-[#00E5FF]/15"
            }`}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenIdx(open ? null : idx)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
            >
              <span className="font-display text-sm font-semibold text-white sm:text-base">
                {item.q}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#00E5FF] transition-transform ${
                  open ? "rotate-180" : ""
                }`}
              />
            </button>
            {open && (
              <div className="border-t border-[#00E5FF]/10 px-5 pb-4 pt-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
