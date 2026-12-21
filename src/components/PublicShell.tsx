import Link from "next/link";
import { Mail, Phone, MapPin, ShieldCheck, Info } from "lucide-react";
import { getAccentClasses, isPlaceholderValue } from "@/lib/template";
import { getSettingsMap } from "@/lib/repositories";

export async function PublicShell({ children }: { children: React.ReactNode }) {
  const settings = await getSettingsMap();
  const accent = getAccentClasses(settings.accent_color || "indigo");
  const showTemplateBanner = settings.template_mode === "true";
  const hasPlaceholderIdentity =
    isPlaceholderValue(settings.event_name) ||
    isPlaceholderValue(settings.college_name) ||
    isPlaceholderValue(settings.iedc_name);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {settings.global_banner_text?.trim() && (
        <div className="bg-slate-900 px-4 py-2 text-center text-xs font-medium text-slate-100">
          {settings.global_banner_text}
        </div>
      )}

      {showTemplateBanner && hasPlaceholderIdentity && (
        <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-center text-xs text-amber-950">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Info className="h-3.5 w-3.5 text-amber-700" />
            Template Mode: Placeholder content is active. Replace event details in the{" "}
            <Link href="/admin" className="underline underline-offset-2 hover:text-amber-700">
              Admin Dashboard
            </Link>{" "}
            before publishing live.
          </span>
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${accent.gradient} text-xs font-bold tracking-wider text-white shadow-sm`}
            >
              {(settings.brand_short_code || "EH").slice(0, 3).toUpperCase()}
            </span>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-bold text-slate-900">
                {settings.event_name}
              </div>
              <div className="truncate text-[11px] text-slate-500">
                {settings.iedc_name}
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <Link href="/events" className="transition hover:text-slate-900">
              Events
            </Link>
            <Link href="/announcements" className="transition hover:text-slate-900">
              Announcements
            </Link>
            <Link href="/status" className="transition hover:text-slate-900">
              Check Status
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 text-slate-500 transition hover:text-slate-900"
            >
              <ShieldCheck className="h-4 w-4" />
              Admin
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/status"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 md:hidden"
            >
              Status
            </Link>
            <Link
              href="/register"
              className={`rounded-lg px-4 py-2 text-xs font-semibold shadow-sm transition sm:text-sm ${accent.primary}`}
            >
              Register Team
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-slate-950 text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
          <div>
            <div className="text-base font-bold text-white">{settings.event_name}</div>
            <p className="mt-1 text-sm text-slate-400">{settings.event_tagline}</p>
            <p className="mt-4 text-xs text-slate-400">
              Organized by <span className="text-slate-200">{settings.iedc_name}</span> at{" "}
              <span className="text-slate-200">{settings.college_name}</span>.
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Platform Links
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/events" className="hover:text-white">
                  Browse Events
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-white">
                  Team Registration
                </Link>
              </li>
              <li>
                <Link href="/status" className="hover:text-white">
                  Registration & Payment Status
                </Link>
              </li>
              <li>
                <Link href="/announcements" className="hover:text-white">
                  Announcements
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-white">
                  Organizer Admin Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Contact
            </div>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-300">
              <li className="flex items-start gap-2">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>{settings.contact_email}</span>
              </li>
              <li className="flex items-start gap-2">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>{settings.contact_number}</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>{settings.contact_address}</span>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 px-4 py-4 text-center text-xs text-slate-500">
          {settings.footer_text}
        </div>
      </footer>
    </div>
  );
}
