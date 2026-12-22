"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Settings,
  Users,
  CreditCard,
  UserCog,
  ScrollText,
  Database,
  LogOut,
  ExternalLink,
} from "lucide-react";
import type { AdminUser } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, roles: ["super_admin", "organizer", "verifier"] },
  { href: "/admin/payments", label: "Payments & OCR", icon: CreditCard, roles: ["super_admin", "organizer", "verifier"] },
  { href: "/admin/registrations", label: "Registrations", icon: Users, roles: ["super_admin", "organizer", "verifier"] },
  { href: "/admin/settings", label: "Site Settings", icon: Settings, roles: ["super_admin", "organizer"] },
  { href: "/admin/dev-data", label: "Template & Data", icon: Database, roles: ["super_admin"] },
  { href: "/admin/users", label: "Admin Users", icon: UserCog, roles: ["super_admin"] },
  { href: "/admin/audit", label: "Audit Logs", icon: ScrollText, roles: ["super_admin"] },
];

export function AdminShell({
  admin,
  children,
}: {
  admin: AdminUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(admin.role));

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-950 text-slate-200 lg:flex">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="text-sm font-bold text-white">IEDC EventHub</div>
          <div className="text-[11px] text-slate-400">Admin Console (Template)</div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {visibleNav.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-slate-800 p-4 space-y-3">
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View Public Website
          </Link>
          <div className="rounded-lg bg-slate-900 p-2.5">
            <div className="truncate text-xs font-semibold text-white">{admin.full_name}</div>
            <div className="truncate text-[11px] text-slate-400">{admin.email}</div>
            <div className="mt-1 inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-300">
              {admin.role.replace("_", " ")}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="text-sm font-bold text-slate-900">EventHub Admin</div>
          <div className="flex flex-wrap gap-2">
            {visibleNav.map((item) => {
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="rounded bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700"
            >
              Logout
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
