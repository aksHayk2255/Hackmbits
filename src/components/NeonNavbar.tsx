"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const LINKS = [
  { href: "/#home", label: "Home" },
  { href: "/#about", label: "About" },
  { href: "/#iedc", label: "IEDC MBITS" },
  { href: "/#why", label: "Why Participate" },
  { href: "/#timeline", label: "Timeline" },
  { href: "/#prizes", label: "Prizes" },
  { href: "/#rules", label: "Rules" },
  { href: "/#faq", label: "FAQ" },
];

export function NeonNavbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[#00E5FF]/15 bg-[#020617]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="shrink-0 font-display text-sm font-bold tracking-[0.14em] text-white uppercase transition hover:text-[#00E5FF]"
        >
          IEDC <span className="text-[#00E5FF]">MBITS</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 text-[13px] font-medium text-slate-300 lg:flex"
        >
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="whitespace-nowrap transition hover:text-white"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <Link
            href="/login"
            className="rounded-lg border border-slate-700/80 bg-[#04122E]/70 px-4 py-2 text-[13px] font-medium text-slate-100 transition hover:border-[#00E5FF]/50 hover:text-white"
          >
            Login
          </Link>
          <Link
            href="/signup"
            className="nm-glow-btn rounded-lg px-4 py-2 text-[13px] font-semibold text-white"
          >
            Register Now
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#00E5FF]/25 bg-[#04122E]/80 text-[#00E5FF] lg:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#00E5FF]/15 bg-[#020617]/98 px-5 pb-6 pt-3 backdrop-blur-xl lg:hidden">
          <nav className="flex flex-col space-y-1 text-sm font-medium text-slate-200">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 transition hover:bg-[#04122E] hover:text-white"
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-slate-700 bg-[#04122E] px-4 py-3 text-center text-sm font-semibold text-white"
            >
              Login
            </Link>
            <Link
              href="/signup"
              onClick={() => setOpen(false)}
              className="nm-glow-btn rounded-lg px-4 py-3 text-center text-sm font-semibold text-white"
            >
              Register Now
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
