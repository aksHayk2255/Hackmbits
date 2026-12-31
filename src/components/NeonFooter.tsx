import Link from "next/link";
import { Mail, Phone, MapPin, Globe, Instagram, Linkedin, ShieldCheck } from "lucide-react";
import { HackMbitsLogo } from "./HackMbitsLogo";
import { HACKMBITS_DEFAULTS } from "@/lib/hackmbits-content";

export function NeonFooter({ settings }: { settings: Record<string, string> }) {
  const email = settings.contact_email || "[CONTACT_EMAIL]";
  const phone = settings.contact_number || "[CONTACT_NUMBER]";
  const address = settings.contact_address || HACKMBITS_DEFAULTS.address;
  const ig = settings.social_instagram || "";
  const li = settings.social_linkedin || "";
  const web = settings.website_url || "";

  const isUrl = (v: string) => /^https?:\/\//i.test(v);

  return (
    <footer className="relative border-t border-[#00E5FF]/15 bg-[#020617] text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-2">
          <HackMbitsLogo size="md" subtitle="Where the night compiles." />
          <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-400">
            Organised by the{" "}
            <span className="font-semibold text-white">{HACKMBITS_DEFAULTS.organizer}</span> at{" "}
            <span className="font-semibold text-white">{HACKMBITS_DEFAULTS.institution}</span>.
          </p>
          <p className="mt-3 font-code text-[11px] text-[#00E5FF]/80">
            {HACKMBITS_DEFAULTS.secondaryTagline}
          </p>
        </div>

        <div>
          <div className="font-code text-[11px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
            Portal
          </div>
          <ul className="mt-4 space-y-2.5 text-xs">
            <li><Link href="/signup" className="hover:text-[#00E5FF]">Create Leader Account</Link></li>
            <li><Link href="/login" className="hover:text-[#00E5FF]">Participant Login</Link></li>
            <li><Link href="/dashboard" className="hover:text-[#00E5FF]">Participant Dashboard</Link></li>
            <li><Link href="/status" className="hover:text-[#00E5FF]">Track Status</Link></li>
            <li>
              <Link href="/admin" className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white">
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Console
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <div className="font-code text-[11px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
            Venue &amp; Contact
          </div>
          <ul className="mt-4 space-y-2.5 text-xs text-slate-300">
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
              <span>{address}</span>
            </li>
            <li className="flex items-start gap-2">
              <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
              <span>{email}</span>
            </li>
            <li className="flex items-start gap-2">
              <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
              <span>{phone}</span>
            </li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            {isUrl(ig) && (
              <a
                href={ig}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="rounded-lg border border-[#00E5FF]/20 bg-[#04122E] p-2 text-slate-300 hover:border-[#00E5FF] hover:text-[#00E5FF]"
              >
                <Instagram className="h-3.5 w-3.5" />
              </a>
            )}
            {isUrl(li) && (
              <a
                href={li}
                target="_blank"
                rel="noreferrer"
                aria-label="LinkedIn"
                className="rounded-lg border border-[#00E5FF]/20 bg-[#04122E] p-2 text-slate-300 hover:border-[#00E5FF] hover:text-[#00E5FF]"
              >
                <Linkedin className="h-3.5 w-3.5" />
              </a>
            )}
            {isUrl(web) && (
              <a
                href={web}
                target="_blank"
                rel="noreferrer"
                aria-label="Website"
                className="rounded-lg border border-[#00E5FF]/20 bg-[#04122E] p-2 text-slate-300 hover:border-[#00E5FF] hover:text-[#00E5FF]"
              >
                <Globe className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800/80 px-4 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>© 2027 HACKMBITS · {HACKMBITS_DEFAULTS.organizerShort}</span>
          <span>MBITS, Kothamangalam · Inter-college Hackathon</span>
        </div>
      </div>
    </footer>
  );
}
