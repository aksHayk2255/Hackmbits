"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  CalendarCog,
  Megaphone,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
} from "lucide-react";
import { HackMbitsLogo } from "./HackMbitsLogo";
import type { AdminUser } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, roles: ["super_admin", "organizer", "verifier"] },
  { href: "/admin/registrations", label: "Registrations", icon: Users, roles: ["super_admin", "organizer", "verifier"] },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, roles: ["super_admin", "organizer", "verifier"] },
  { href: "/admin/events", label: "Events & Content", icon: CalendarCog, roles: ["super_admin", "organizer"] },
  { href: "/admin/announcements", label: "Announcements", icon: Megaphone, roles: ["super_admin", "organizer"] },
  { href: "/admin/settings", label: "Settings", icon: Settings, roles: ["super_admin", "organizer"] },
];

const SETTINGS_CHILD_PATHS = ["/admin/settings", "/admin/users", "/admin/audit", "/admin/dev-data"];

function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/settings") {
    return SETTINGS_CHILD_PATHS.some((p) => pathname.startsWith(p));
  }
  return pathname.startsWith(href);
}

export function AdminShell({
  admin,
  children,
}: {
  admin: AdminUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(admin.role));

  return (
    <div className="flex min-h-screen bg-[#020617] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[#00E5FF]/15 bg-[#04122E]/90 text-slate-200 backdrop-blur-xl lg:flex">
        <div className="border-b border-[#00E5FF]/15 px-5 py-4">
          <Link href="/admin" className="block">
            <HackMbitsLogo size="sm" subtitle="ADMIN CONSOLE" />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Admin navigation">
          {visibleNav.map((item) => {
            const active = isNavItemActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-[#0057FF]/35 to-[#00E5FF]/15 text-[#00E5FF] ring-1 ring-[#00E5FF]/40 shadow-[0_0_16px_rgba(0,87,255,0.28)]"
                    : "text-slate-300 hover:bg-[#07193d] hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-[#00E5FF]/15 p-4">
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-[#00E5FF]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View Public Website
          </Link>
          <div className="rounded-xl border border-[#00E5FF]/15 bg-[#020617]/80 p-3">
            <div className="truncate text-xs font-semibold text-white">{admin.full_name}</div>
            <div className="truncate text-[11px] text-slate-400">{admin.email}</div>
            <div className="mt-1.5 inline-block rounded-full border border-[#00E5FF]/30 bg-[#0057FF]/20 px-2 py-0.5 font-code text-[10px] font-semibold uppercase tracking-wider text-[#00E5FF]">
              {admin.role.replace("_", " ")}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#020617]/60 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col nm-grid-bg">
        {/* Mobile Header & Collapsible Menu */}
        <header className="sticky top-0 z-40 border-b border-[#00E5FF]/15 bg-[#04122E]/95 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Link href="/admin" onClick={() => setMobileOpen(false)}>
              <HackMbitsLogo size="sm" subtitle="ADMIN" />
            </Link>
            <button
              type="button"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#00E5FF]/30 bg-[#020617] text-[#00E5FF]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>

          {mobileOpen && (
            <nav
              aria-label="Mobile admin navigation"
              className="space-y-1 border-t border-[#00E5FF]/15 bg-[#020617]/95 px-3 py-3"
            >
              {visibleNav.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#0057FF]/30 text-[#00E5FF] ring-1 ring-[#00E5FF]/40"
                        : "text-slate-300 hover:bg-[#07193d] hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}

              <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">{admin.full_name}</div>
                  <div className="font-code text-[10px] uppercase text-[#00E5FF]">
                    {admin.role.replace("_", " ")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </nav>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
