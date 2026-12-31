"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { HackMbitsLogo } from "./HackMbitsLogo";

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
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="shrink-0">
          <HackMbitsLogo size="sm" subtitle="IEDC MBITS" />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-5 text-xs font-medium text-slate-300 xl:flex"
        >
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="transition hover:text-[#00E5FF]"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/login"
            className="rounded-lg border border-slate-700 bg-[#04122E]/80 px-4 py-2 text-xs font-semibold text-slate-100 transition hover:border-[#00E5FF]/50 hover:text-[#00E5FF]"
          >
            Login
          </Link>
          <Link
            href="/signup"
            className="nm-glow-btn rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
          >
            Register Now
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#00E5FF]/25 bg-[#04122E] text-[#00E5FF] md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#00E5FF]/15 bg-[#020617]/95 px-4 pb-5 pt-3 backdrop-blur-xl md:hidden">
          <nav className="grid grid-cols-2 gap-1.5 text-sm text-slate-200">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 hover:bg-[#04122E] hover:text-[#00E5FF]"
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-slate-700 bg-[#04122E] px-4 py-2.5 text-center text-xs font-semibold text-white"
            >
              Login
            </Link>
            <Link
              href="/signup"
              onClick={() => setOpen(false)}
              className="nm-glow-btn rounded-lg px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-white"
            >
              Register Now
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
