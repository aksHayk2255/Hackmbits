import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Clock,
  Code2,
  Cpu,
  ExternalLink,
  Lightbulb,
  MapPin,
  Rocket,
  Sparkles,
  Terminal,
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
      ? primaryEvent.schedule.map((s) => ({
          date: `${s.day}${s.time ? ` · ${s.time}` : ""}`,
          label: s.title,
          detail: s.description,
        }))
      : OFFICIAL_TIMELINE;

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

          <div className="mt-6 inline-flex items-center justify-center rounded-full border border-[#00E5FF]/25 bg-[#04122E]/80 px-4 py-1.5 text-xs font-medium tracking-wide text-[#00E5FF]">
            13-Hour Overnight Hackathon · {HACKMBITS_DEFAULTS.organizerShort}
          </div>

          <h1 className="mt-5 font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
            Where the Night <span className="nm-text-gradient">Compiles.</span>
          </h1>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {dateDisplay} · {venueDisplay}
            <br className="sm:hidden" />
            <span className="hidden sm:inline"> · </span>
            Organised by <span className="font-medium text-white">{HACKMBITS_DEFAULTS.organizer}</span>
          </p>

          {/* Centered CTAs — full-width on narrow phones, inline on tablet/desktop */}
          <div className="mt-8 flex w-full max-w-sm flex-col gap-3 sm:max-w-none sm:w-auto sm:flex-row sm:items-center sm:justify-center sm:gap-4">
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
              Explore Event
            </a>
          </div>

          {/* Centered Live Countdown */}
          <div className="mt-10 flex w-full flex-col items-center">
            <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
              Starts 15 January 2027 · 6:30 PM IST
            </div>
            <CountdownTimer
              targetIso={HACKMBITS_DEFAULTS.eventStartIso}
              endIso={HACKMBITS_DEFAULTS.eventEndIso}
            />
          </div>
        </div>
      </section>

      {/* =====================================================================
          EVENT INFORMATION STRIP
         ===================================================================== */}
      <section className="border-b border-[#00E5FF]/15 bg-[#04122E]/75">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-3 px-5 py-6 sm:grid-cols-3 sm:gap-4 sm:px-6 lg:grid-cols-5 lg:px-8">
          {[
            { icon: Calendar, label: "15–16 Jan 2027", span: "" },
            { icon: Clock, label: "13 Hours", span: "" },
            { icon: Trophy, label: `${prizePoolDisplay} Prize Pool`, span: "" },
            { icon: Users, label: "1–4 Members", span: "" },
            { icon: MapPin, label: "MBITS, Kothamangalam", span: "col-span-2 sm:col-span-2 lg:col-span-1" },
          ].map(({ icon: Icon, label, span }) => (
            <div
              key={label}
              className={`flex items-center justify-center gap-2.5 rounded-xl border border-[#00E5FF]/12 bg-[#020617]/55 px-3 py-3.5 text-center ${span}`}
            >
              <Icon className="h-4 w-4 shrink-0 text-[#00E5FF]" />
              <span className="text-xs font-semibold text-white">
                {label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          ABOUT HACKMBITS
         ===================================================================== */}
      <section id="about" className="relative mx-auto max-w-7xl px-5 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
              About HackMBITS
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
              One Night. One Arena.{" "}
              <span className="nm-text-electric">Pure Build Mode.</span>
            </h2>
            <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-300 sm:text-base">
              {HACKMBITS_DEFAULTS.aboutParagraphs.map((para, i) => (
                <p
                  key={i}
                  className={
                    i === HACKMBITS_DEFAULTS.aboutParagraphs.length - 1
                      ? "font-semibold text-[#00E5FF]"
                      : ""
                  }
                >
                  {para}
                </p>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="nm-glass rounded-2xl p-6 sm:p-7">
              <h3 className="font-display text-base font-bold text-white">
                Event Overview
              </h3>
              <dl className="mt-5 divide-y divide-slate-800/80 text-sm">
                {[
                  ["Event", "HACKMBITS 2027"],
                  ["Format", "13-hour overnight hackathon"],
                  ["Eligibility", "B.Tech, MCA & BCA students"],
                  ["Team Size", "1 to 4 members"],
                  ["Registration Fee", "₹800 per team"],
                  ["Prize Pool", prizePoolDisplay],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <dt className="text-slate-400">{label}</dt>
                    <dd className="text-right font-semibold text-white">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          ABOUT IEDC MBITS
         ===================================================================== */}
      <section
        id="iedc"
        className="border-y border-[#00E5FF]/15 bg-[#04122E]/40 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
                Organiser
              </div>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                About IEDC MBITS
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                The <strong className="font-semibold text-white">{HACKMBITS_DEFAULTS.organizer}</strong> serves as
                the campus hub for innovation, entrepreneurship development, mentorship, and student
                technical initiatives at{" "}
                <strong className="font-semibold text-white">{HACKMBITS_DEFAULTS.institution}</strong>.
              </p>
            </div>
            <a
              href={HACKMBITS_DEFAULTS.iedcReferenceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/25 bg-[#020617]/70 px-4 py-2.5 text-xs font-semibold text-[#00E5FF] transition hover:border-[#00E5FF] hover:bg-[#04122E]"
            >
              Official IEDC Page
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
            {IEDC_POINTS.map((item) => (
              <div key={item.title} className="nm-glass nm-glass-hover rounded-2xl p-6">
                <Sparkles className="h-5 w-5 text-[#00E5FF]" />
                <h3 className="mt-4 font-display text-base font-bold text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          WHY PARTICIPATE
         ===================================================================== */}
      <section id="why" className="mx-auto max-w-7xl px-5 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Why Participate
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Why Build at <span className="nm-text-electric">HACKMBITS?</span>
          </h2>
        </div>

        <div className="mt-10 grid gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4">
          {WHY_PARTICIPATE_ITEMS.map((item, idx) => {
            const icons = [Zap, Trophy, Rocket, Users, Cpu, Lightbulb, Code2, Terminal];
            const Icon = icons[idx % icons.length];
            return (
              <div
                key={item.title}
                className="nm-glass nm-glass-hover rounded-2xl p-5 sm:p-6"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00E5FF]/20 bg-[#0057FF]/12 text-[#00E5FF]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          EVENT TRACKS
         ===================================================================== */}
      <section
        id="tracks"
        className="border-y border-[#00E5FF]/15 bg-[#04122E]/45 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-5xl px-5 text-center sm:px-6">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Tracks &amp; Problem Statements
          </div>
          {tracks.length > 0 ? (
            <div className="mt-10 grid gap-5 text-left sm:grid-cols-2 lg:grid-cols-3">
              {tracks.map((t, i) => (
                <div key={i} className="nm-glass nm-glass-hover rounded-2xl p-6">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#00E5FF]">
                    Track 0{i + 1}
                  </div>
                  <h3 className="mt-2 font-display text-lg font-bold text-white">
                    {t.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-300">{t.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="nm-glass mx-auto mt-8 max-w-2xl rounded-2xl border border-[#00E5FF]/20 p-8 sm:p-12">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                THE CHALLENGES{" "}
                <span className="nm-text-gradient">ARE COMING.</span>
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
                Tracks and problem statements will be announced soon. Stay tuned for updates from the organisers.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          EVENT TIMELINE
         ===================================================================== */}
      <section id="timeline" className="mx-auto max-w-5xl px-5 py-16 sm:px-6 sm:py-20">
        <div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Schedule
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Event Timeline
          </h2>
        </div>

        <div className="relative mt-10 space-y-4 before:absolute before:left-[18px] before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-[#00E5FF]/70 before:via-[#0057FF]/50 before:to-transparent sm:mt-12 sm:space-y-5 sm:before:left-1/2">
          {timeline.map((step, i) => {
            const left = i % 2 === 0;
            return (
              <div
                key={`${step.date}-${step.label}`}
                className={`relative flex items-start gap-4 sm:items-center sm:gap-5 ${
                  left ? "sm:flex-row" : "sm:flex-row-reverse"
                }`}
              >
                <div className="relative z-10 mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#00E5FF]/50 bg-[#020617] text-xs font-bold tabular-nums text-[#00E5FF] sm:absolute sm:left-1/2 sm:mt-0 sm:-translate-x-1/2">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div
                  className={`nm-glass nm-glass-hover w-full rounded-2xl p-4 sm:w-[calc(50%-34px)] sm:p-5 ${
                    left ? "sm:text-right" : "sm:text-left"
                  }`}
                >
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#00E5FF]">
                    {step.date}
                  </div>
                  <h3 className="mt-1 font-display text-base font-bold text-white">
                    {step.label}
                  </h3>
                  {step.detail && (
                    <p className="mt-1 text-sm leading-relaxed text-slate-400">{step.detail}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          PRIZES
         ===================================================================== */}
      <section
        id="prizes"
        className="relative overflow-hidden border-y border-[#00E5FF]/15 bg-[#04122E]/50 py-16 sm:py-20"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,87,255,0.16),transparent_62%)]" />
        <div className="relative mx-auto max-w-3xl px-5 text-center sm:px-6">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Rewards
          </div>
          <div className="nm-glass nm-neon-border mx-auto mt-6 rounded-3xl p-8 sm:p-14">
            <Trophy className="mx-auto h-11 w-11 text-[#00E5FF]" />
            <div className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
              Total Prize Pool
            </div>
            <div className="mt-2 font-display text-5xl font-extrabold tracking-tight nm-text-gradient sm:text-7xl">
              {prizePoolDisplay}
            </div>
            <p className="mx-auto mt-4 max-w-md text-sm text-slate-400">
              Prize distribution details will be announced by the organisers.
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          RULES & ELIGIBILITY
         ===================================================================== */}
      <section id="rules" className="mx-auto max-w-4xl px-5 py-16 sm:px-6 sm:py-20">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
            Guidelines
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Rules &amp; Eligibility
          </h2>
        </div>

        <ul className="mt-8 space-y-3">
          {rules.map((rule, i) => (
            <li
              key={i}
              className="nm-glass flex items-start gap-4 rounded-xl p-4 text-sm leading-relaxed text-slate-200 sm:p-5"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#00E5FF]/25 bg-[#0057FF]/12 text-xs font-bold tabular-nums text-[#00E5FF]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="pt-0.5">{rule}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* =====================================================================
          FAQ
         ===================================================================== */}
      <section
        id="faq"
        className="border-t border-[#00E5FF]/15 bg-[#04122E]/35 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-4xl px-5 sm:px-6">
          <div className="text-center">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF]">
              FAQ
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="mt-10">
            <NeonFaqAccordion items={faqs} />
          </div>

          <div className="nm-glass mt-12 rounded-2xl border border-[#00E5FF]/25 p-7 text-center sm:mt-14 sm:p-10">
            <h3 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Ready to Build?
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-300">
              Create your Team Leader account, register 1–4 members for a flat ₹800 per team, and track your status online.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/signup"
                className="nm-glow-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold text-white sm:w-auto"
              >
                Register Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center rounded-xl border border-slate-600 bg-[#020617] px-7 py-3.5 text-sm font-semibold text-white hover:border-[#00E5FF]/60 hover:text-[#00E5FF] sm:w-auto"
              >
                Participant Login
              </Link>
            </div>
          </div>
        </div>
      </section>

      <NeonFooter settings={settings} />
    </div>
  );
}
