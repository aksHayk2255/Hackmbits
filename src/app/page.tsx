import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  MapPin,
  Rocket,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { CountdownTimer } from "@/components/CountdownTimer";
import { NeonFaqAccordion } from "@/components/NeonFaqAccordion";
import { NeonFooter } from "@/components/NeonFooter";
import { NeonNavbar } from "@/components/NeonNavbar";
import {
  HACKMBITS_DEFAULTS,
  IEDC_POINTS,
  OFFICIAL_FAQS,
  OFFICIAL_RULES,
  OFFICIAL_TIMELINE,
  WHY_PARTICIPATE_ITEMS,
} from "@/lib/hackmbits-content";
import { getPublishedEvents, getSettingsMap } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [settings, events] = await Promise.all([
    getSettingsMap().catch(() => ({} as Record<string, string>)),
    getPublishedEvents().catch(() => []),
  ]);

  const primaryEvent = events[0] ?? null;

  // Dynamic DB content falls back strictly to verified official HACKMBITS 2027 facts
  const faqs =
    primaryEvent && primaryEvent.faqs.length > 0
      ? primaryEvent.faqs.map((f) => ({ q: f.question, a: f.answer }))
      : OFFICIAL_FAQS;

  const rules =
    primaryEvent && primaryEvent.rules.length > 0
      ? primaryEvent.rules.map((r) =>
          r.description ? `${r.title}: ${r.description}` : r.title
        )
      : OFFICIAL_RULES;

  const timeline =
    primaryEvent && primaryEvent.schedule.length > 0
      ? primaryEvent.schedule
          .filter((s) => !/^(event day|hackathon ends)$/i.test((s.title || "").trim()))
          .map((s) => ({
            date: `${s.day.replace(/January/i, "Jan")}${s.time ? ` · ${s.time}` : ""}`,
            label: s.title.replace(/Scheduled Ending Time/i, "Concludes"),
          }))
      : OFFICIAL_TIMELINE.map((s) => ({ date: s.date, label: s.label }));

  const tracks = primaryEvent?.tracks ?? [];
  const prizePoolDisplay = settings.prize_pool_label && !settings.prize_pool_label.startsWith("[")
    ? settings.prize_pool_label
    : HACKMBITS_DEFAULTS.prizePoolLabel;
  const dateDisplay = settings.event_date && !settings.event_date.startsWith("[")
    ? settings.event_date
    : HACKMBITS_DEFAULTS.dateLabel;
  const venueDisplay = settings.event_venue && !settings.event_venue.startsWith("[")
    ? settings.event_venue
    : HACKMBITS_DEFAULTS.institutionShort;

  return (
    <div className="min-h-screen bg-[#020617] text-white">
      <NeonNavbar />

      {/* =====================================================================
          HERO — Clean, Centered Official Logo & Event Overview
         ===================================================================== */}
      <section
        id="home"
        className="nm-grid-bg relative overflow-hidden border-b border-[#00E5FF]/15"
      >
        {/* Subtle ambient background glow */}
        <div className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[520px] -translate-x-1/2 rounded-full bg-[#0057FF]/18 blur-[140px]" />
        <div className="pointer-events-none absolute bottom-0 left-1/2 h-[260px] w-[420px] -translate-x-1/2 rounded-full bg-[#00E5FF]/10 blur-[120px]" />

        <div className="relative mx-auto flex max-w-4xl flex-col items-center px-5 pt-10 pb-14 text-center sm:px-6 sm:pt-14 sm:pb-20 lg:px-8 lg:pt-16">
          {/* Center-Aligned Official HACKMBITS Logo — First Thing Visitors See */}
          <div className="relative flex w-full items-center justify-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute h-36 w-64 sm:h-48 sm:w-[440px] rounded-full bg-gradient-to-r from-[#0057FF]/25 via-[#00E5FF]/18 to-[#0057FF]/25 blur-[80px]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/branding/hackmbits-wordmark.png?v=2"
              alt="HACKMBITS 2027 — Build. Innovate. Disrupt."
              width={560}
              height={215}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="relative mx-auto h-auto w-full max-w-[270px] sm:max-w-[400px] lg:max-w-[480px] object-contain select-none nm-float-slow [filter:contrast(1.05)_saturate(1.1)_drop-shadow(0_0_20px_rgba(0,229,255,0.3))]"
            />
          </div>

          <h1 className="mt-6 font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
            Where the Night <span className="nm-text-gradient">Compiles.</span>
          </h1>

          <p className="mt-3 text-sm font-medium text-slate-300 sm:text-base">
            {dateDisplay} · {venueDisplay}
          </p>

          {/* Centered CTAs — full-width on narrow phones, inline on tablet/desktop */}
          <div className="mt-7 flex w-full max-w-sm flex-col gap-3 sm:max-w-none sm:w-auto sm:flex-row sm:items-center sm:justify-center sm:gap-4">
            <Link
              href="/signup"
              className="nm-glow-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold text-white sm:w-auto"
            >
              Register Now
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#about"
              className="inline-flex w-full items-center justify-center rounded-xl border border-[#00E5FF]/25 bg-[#04122E]/70 px-7 py-3.5 text-sm font-semibold text-slate-100 transition hover:border-[#00E5FF]/60 hover:text-white sm:w-auto"
            >
              Details
            </a>
          </div>

          {/* Centered Live Countdown */}
          <div className="mt-9 flex w-full flex-col items-center">
            <CountdownTimer
              targetIso={HACKMBITS_DEFAULTS.eventStartIso}
              endIso={HACKMBITS_DEFAULTS.eventEndIso}
            />
          </div>
        </div>
      </section>

      {/* =====================================================================
          KEY FACTS STRIP — Single At-a-Glance Summary
         ===================================================================== */}
      <section className="border-b border-[#00E5FF]/15 bg-[#04122E]/75">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-3 px-5 py-5 sm:grid-cols-4 sm:gap-4 sm:px-6 lg:px-8">
          {[
            { icon: Clock, label: "13 Hours", sub: "Overnight" },
            { icon: Trophy, label: prizePoolDisplay, sub: "Prize Pool" },
            { icon: Users, label: "1–4 Members", sub: "₹800 / Team" },
            { icon: Calendar, label: "5–13 Jan", sub: "Registration" },
          ].map(({ icon: Icon, label, sub }) => (
            <div
              key={sub}
              className="flex items-center gap-3 rounded-xl border border-[#00E5FF]/12 bg-[#020617]/55 px-3.5 py-3"
            >
              <Icon className="h-4 w-4 shrink-0 text-[#00E5FF]" />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">{label}</div>
                <div className="truncate text-[11px] text-slate-400">{sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          ABOUT — Short & Scannable
         ===================================================================== */}
      <section id="about" className="mx-auto max-w-5xl px-5 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            About
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            13-Hour Overnight Hackathon
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {HACKMBITS_DEFAULTS.aboutParagraphs[1]}
          </p>
          <p className="mt-3 text-sm font-semibold text-[#00E5FF]">
            {HACKMBITS_DEFAULTS.aboutParagraphs[3]}
          </p>
          <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-[#00E5FF]" />
            Open to B.Tech, MCA &amp; BCA students · {HACKMBITS_DEFAULTS.institutionShort}
          </p>
        </div>
      </section>

      {/* =====================================================================
          ABOUT IEDC MBITS — Compact 4-Card Row
         ===================================================================== */}
      <section
        id="iedc"
        className="border-y border-[#00E5FF]/15 bg-[#04122E]/40 py-14 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
                Organised by
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                IEDC MBITS
              </h2>
            </div>
            <a
              href={HACKMBITS_DEFAULTS.iedcReferenceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/25 bg-[#020617]/70 px-4 py-2 text-xs font-semibold text-[#00E5FF] transition hover:border-[#00E5FF]"
            >
              Official Page
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {IEDC_POINTS.map((item) => (
              <div key={item.title} className="nm-glass rounded-2xl p-4 sm:p-5">
                <Sparkles className="h-4 w-4 text-[#00E5FF]" />
                <h3 className="mt-3 font-display text-sm font-bold text-white sm:text-base">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          WHY PARTICIPATE — 4 Crisp Highlights
         ===================================================================== */}
      <section id="why" className="mx-auto max-w-6xl px-5 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Why Join
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Why Build at <span className="nm-text-electric">HACKMBITS?</span>
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {WHY_PARTICIPATE_ITEMS.map((item, idx) => {
            const icons = [Zap, Trophy, Rocket, Sparkles];
            const Icon = icons[idx % icons.length];
            return (
              <div key={item.title} className="nm-glass rounded-2xl p-4 sm:p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00E5FF]/20 bg-[#0057FF]/12 text-[#00E5FF]">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3.5 font-display text-sm font-bold text-white sm:text-base">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          TRACKS
         ===================================================================== */}
      <section
        id="tracks"
        className="border-y border-[#00E5FF]/15 bg-[#04122E]/45 py-14 sm:py-16"
      >
        <div className="mx-auto max-w-4xl px-5 text-center sm:px-6">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Tracks
          </div>
          {tracks.length > 0 ? (
            <div className="mt-7 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-3">
              {tracks.map((t, i) => (
                <div key={i} className="nm-glass rounded-2xl p-5">
                  <div className="text-xs font-semibold text-[#00E5FF]">Track 0{i + 1}</div>
                  <h3 className="mt-1.5 font-display text-base font-bold text-white">{t.name}</h3>
                  <p className="mt-1 text-xs text-slate-300">{t.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="nm-glass mx-auto mt-6 max-w-xl rounded-2xl border border-[#00E5FF]/20 p-7 sm:p-10">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                THE CHALLENGES <span className="nm-text-gradient">ARE COMING.</span>
              </h2>
              <p className="mt-2.5 text-sm text-slate-400">
                Announcing soon.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          TIMELINE — Clean Scannable List
         ===================================================================== */}
      <section id="timeline" className="mx-auto max-w-3xl px-5 py-14 sm:px-6 sm:py-16">
        <div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Schedule
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Timeline
          </h2>
        </div>

        <ol className="mt-8 divide-y divide-slate-800/80 overflow-hidden rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/45">
          {timeline.map((step, i) => (
            <li
              key={`${step.date}-${step.label}`}
              className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0057FF]/15 text-[11px] font-bold tabular-nums text-[#00E5FF]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-display text-sm font-bold text-white sm:text-base">
                  {step.label}
                </span>
              </div>
              <span className="pl-9 text-xs font-medium tabular-nums text-[#00E5FF] sm:pl-0 sm:text-sm">
                {step.date}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* =====================================================================
          PRIZE POOL
         ===================================================================== */}
      <section
        id="prizes"
        className="border-y border-[#00E5FF]/15 bg-[#04122E]/50 py-14 sm:py-16"
      >
        <div className="mx-auto max-w-2xl px-5 text-center sm:px-6">
          <Trophy className="mx-auto h-9 w-9 text-[#00E5FF]" />
          <div className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
            Total Prize Pool
          </div>
          <div className="mt-1 font-display text-5xl font-extrabold tracking-tight nm-text-gradient sm:text-6xl">
            {prizePoolDisplay}
          </div>
        </div>
      </section>

      {/* =====================================================================
          RULES & ELIGIBILITY
         ===================================================================== */}
      <section id="rules" className="mx-auto max-w-3xl px-5 py-14 sm:px-6 sm:py-16">
        <div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Guidelines
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Rules
          </h2>
        </div>

        <ul className="mt-7 divide-y divide-slate-800/80 overflow-hidden rounded-2xl border border-[#00E5FF]/15 bg-[#04122E]/40">
          {rules.map((rule, i) => (
            <li
              key={i}
              className="flex items-start gap-3.5 px-5 py-3.5 text-sm leading-relaxed text-slate-200"
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0057FF]/15 text-[11px] font-bold tabular-nums text-[#00E5FF]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* =====================================================================
          FAQ & CTA
         ===================================================================== */}
      <section
        id="faq"
        className="border-t border-[#00E5FF]/15 bg-[#04122E]/35 py-14 sm:py-16"
      >
        <div className="mx-auto max-w-3xl px-5 sm:px-6">
          <div className="text-center">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              FAQ
            </h2>
          </div>
          <div className="mt-7">
            <NeonFaqAccordion items={faqs} />
          </div>

          <div className="nm-glass mt-12 rounded-2xl border border-[#00E5FF]/25 p-7 text-center sm:p-9">
            <h3 className="font-display text-xl font-bold text-white sm:text-2xl">
              Ready to Build?
            </h3>
            <p className="mt-1.5 text-sm text-slate-400">
              1–4 members · ₹800 per team
            </p>
            <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/signup"
                className="nm-glow-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold text-white sm:w-auto"
              >
                Register Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center rounded-xl border border-slate-600 bg-[#020617] px-7 py-3 text-sm font-semibold text-white hover:border-[#00E5FF]/60 hover:text-[#00E5FF] sm:w-auto"
              >
                Login
              </Link>
            </div>
          </div>
        </div>
      </section>

      <NeonFooter settings={settings} />
    </div>
  );
}
