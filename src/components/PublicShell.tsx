import Link from "next/link";
import { Mail, Phone, MapPin, Info, Search } from "lucide-react";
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
        <div className="border-t border-slate-800 px-4 py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span>{settings.footer_text}</span>
            <Link
              href="/status"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              Check Status
            </Link>
          </div>
        </div>
        {showTemplateBanner && hasPlaceholderIdentity && (
          <div className="border-t border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center text-xs text-amber-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Info className="h-3.5 w-3.5 text-amber-400" />
              Template Mode: Placeholder content is active. Replace event details in the{" "}
              <Link href="/admin" className="underline underline-offset-2 hover:text-amber-100">
                Admin Dashboard
              </Link>{" "}
              before publishing live.
            </span>
          </div>
        )}
      </footer>
    </div>
  );
}
