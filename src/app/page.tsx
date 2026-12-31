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
  MousePointer2,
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
          SECTION B: HERO — Full-Screen Neon Midnight Experience
         ===================================================================== */}
      <section
        id="home"
        className="nm-grid-bg relative overflow-hidden border-b border-[#00E5FF]/15"
      >
        {/* Blurred electric blue / cyan light leaks */}
        <div className="pointer-events-none absolute -top-24 left-1/4 h-[460px] w-[460px] rounded-full bg-[#0057FF]/25 blur-[140px] nm-pulse-glow" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-[420px] w-[420px] rounded-full bg-[#00E5FF]/18 blur-[130px] nm-pulse-glow" />

        {/* Subtle floating coding symbols */}
        <span className="pointer-events-none absolute left-[6%] top-28 hidden font-code text-xl text-[#00E5FF]/20 nm-float lg:block">
          {"</>"}
        </span>
        <span className="pointer-events-none absolute right-[8%] top-32 hidden font-code text-2xl text-[#0057FF]/30 nm-float-slow lg:block">
          {"{ build }"}
        </span>
        <span className="pointer-events-none absolute bottom-28 left-[12%] hidden font-code text-sm text-[#00E5FF]/25 nm-float-slow md:block">
          {"const night = compile();"}
        </span>
        <span className="pointer-events-none absolute bottom-24 right-[10%] hidden font-code text-lg text-[#00E5FF]/20 nm-float md:block">
          {"=> 13h"}
        </span>

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24 lg:px-8">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/35 bg-[#04122E]/85 px-4 py-1.5 font-code text-[11px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
              <Terminal className="h-3.5 w-3.5" />
              13-Hour Overnight Hackathon · {HACKMBITS_DEFAULTS.organizerShort}
            </div>

            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-7xl">
              WHERE THE NIGHT
              <br />
              <span className="nm-text-gradient">COMPILES.</span>
            </h1>

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 font-code text-xs uppercase tracking-[0.16em] text-slate-300 sm:text-sm">
              <span className="font-bold text-white">HACKMBITS 2027</span>
              <span className="text-[#00E5FF]">/</span>
              <span>{dateDisplay}</span>
              <span className="text-[#00E5FF]">/</span>
              <span>{venueDisplay}</span>
            </div>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Organised by <strong className="text-white">{HACKMBITS_DEFAULTS.organizer}</strong>.{" "}
              {HACKMBITS_DEFAULTS.secondaryTagline}
            </p>

            {/* CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/signup"
                className="nm-glow-btn inline-flex items-center gap-2 rounded-xl px-7 py-3.5 font-display text-sm font-bold uppercase tracking-wider text-white"
              >
                Register Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#about"
                className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/30 bg-[#04122E]/70 px-6 py-3.5 text-sm font-semibold text-white transition hover:border-[#00E5FF] hover:bg-[#04122E]"
              >
                Explore Event
              </a>
            </div>

            {/* Live Countdown */}
            <div className="mt-10">
              <div className="mb-2.5 font-code text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                Countdown to Compile · 15 Jan 2027 · 6:30 PM IST
              </div>
              <CountdownTimer
                targetIso={HACKMBITS_DEFAULTS.eventStartIso}
                endIso={HACKMBITS_DEFAULTS.eventEndIso}
              />
            </div>
          </div>

          {/* Right Hero Stacked Typography Card (HACK / M / BITS) */}
          <div className="relative lg:col-span-5">
            <div className="nm-selection-box relative mx-auto max-w-md rounded-2xl bg-[#04122E]/70 p-6 sm:p-8 backdrop-blur-xl -rotate-1 hover:rotate-0 transition-transform duration-500">
              <div className="flex items-center justify-between border-b border-[#00E5FF]/15 pb-3 font-code text-[10px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#00E5FF]" />
                  arena.hackmbits.2027
                </span>
                <span className="text-[#00E5FF]">NO SLEEP MODE</span>
              </div>

              <div className="py-8 text-center font-display font-black leading-[0.86] tracking-[-0.05em] select-none">
                <div className="text-6xl text-white sm:text-7xl">HACK</div>
                <div className="relative my-1 flex items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute h-24 w-24 rounded-full bg-[#00E5FF]/25 blur-2xl nm-pulse-glow"
                  />
                  <span className="relative text-7xl sm:text-8xl nm-m-animate">
                    M
                  </span>
                </div>
                <div className="text-6xl text-white sm:text-7xl">BITS</div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-[#00E5FF]/15 pt-4 font-code text-[11px]">
                <div className="rounded-lg border border-slate-800 bg-[#020617]/80 px-3 py-2">
                  <div className="text-slate-500">FEE / PERSON</div>
                  <div className="font-bold text-[#00E5FF]">₹200</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#020617]/80 px-3 py-2">
                  <div className="text-slate-500">PRIZE POOL</div>
                  <div className="font-bold text-white">{prizePoolDisplay}</div>
                </div>
              </div>

              <MousePointer2 className="pointer-events-none absolute -bottom-4 -right-3 h-7 w-7 text-[#00E5FF] drop-shadow-[0_0_12px_rgba(0,229,255,0.8)]" />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION C: EVENT INFORMATION STRIP
         ===================================================================== */}
      <section className="border-b border-[#00E5FF]/15 bg-[#04122E]/85">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-6 sm:px-6 md:grid-cols-3 lg:grid-cols-5 lg:px-8">
          {[
            { icon: Calendar, label: "15–16 JAN 2027" },
            { icon: Clock, label: "13 HOURS" },
            { icon: Trophy, label: `${prizePoolDisplay} PRIZE POOL` },
            { icon: Users, label: "1–4 MEMBERS" },
            { icon: MapPin, label: "MBITS KOTHAMANGALAM" },
          ].map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex items-center justify-center gap-2.5 rounded-xl border border-[#00E5FF]/15 bg-[#020617]/60 px-3 py-3 text-center"
            >
              <Icon className="h-4 w-4 shrink-0 text-[#00E5FF]" />
              <span className="font-code text-[11px] font-bold tracking-wider text-white sm:text-xs">
                {label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          SECTION D: ABOUT HACKMBITS
         ===================================================================== */}
      <section id="about" className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              // About HackMBITS
            </div>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              One Night. One Arena.{" "}
              <span className="nm-text-electric">Pure Build Mode.</span>
            </h2>
            <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-300 sm:text-base">
              {HACKMBITS_DEFAULTS.aboutParagraphs.map((para, i) => (
                <p
                  key={i}
                  className={
                    i === HACKMBITS_DEFAULTS.aboutParagraphs.length - 1
                      ? "font-code font-bold text-[#00E5FF]"
                      : ""
                  }
                >
                  {para}
                </p>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="nm-glass nm-glass-hover rounded-2xl p-6 rotate-1">
              <div className="flex items-center gap-2 font-code text-xs text-[#00E5FF]">
                <Code2 className="h-4 w-4" />
                hackmbits.config.json
              </div>
              <pre className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-[#020617] p-4 font-code text-xs leading-relaxed text-slate-300">
{`{
  "event": "HACKMBITS 2027",
  "mode": "13-hour overnight",
  "eligibility": ["B.Tech", "MCA", "BCA"],
  "teamSize": { "min": 1, "max": 4 },
  "feePerParticipant": 200,
  "prizePool": "₹20,000",
  "sleepMode": false
}`}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION E: ABOUT IEDC MBITS
         ===================================================================== */}
      <section
        id="iedc"
        className="border-y border-[#00E5FF]/15 bg-[#04122E]/45 py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
                // Organiser
              </div>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                About IEDC MBITS
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                The <strong className="text-white">{HACKMBITS_DEFAULTS.organizer}</strong> serves as
                the campus hub for innovation, entrepreneurship development, mentorship, and student
                technical initiatives at{" "}
                <strong className="text-white">{HACKMBITS_DEFAULTS.institution}</strong>.
              </p>
            </div>
            <a
              href={HACKMBITS_DEFAULTS.iedcReferenceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/30 bg-[#020617]/70 px-4 py-2.5 text-xs font-semibold text-[#00E5FF] transition hover:border-[#00E5FF] hover:bg-[#04122E]"
            >
              Official IEDC Page
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {IEDC_POINTS.map((item) => (
              <div key={item.title} className="nm-glass nm-glass-hover rounded-2xl p-6">
                <Sparkles className="h-5 w-5 text-[#00E5FF]" />
                <h3 className="mt-4 font-display text-base font-bold text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION F: WHY PARTICIPATE?
         ===================================================================== */}
      <section id="why" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
            // Why Participate
          </div>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Why Build at <span className="nm-text-electric">HACKMBITS?</span>
          </h2>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WHY_PARTICIPATE_ITEMS.map((item, idx) => {
            const icons = [Zap, Trophy, Rocket, Users, Cpu, Lightbulb, Code2, Terminal];
            const Icon = icons[idx % icons.length];
            return (
              <div
                key={item.title}
                className="nm-glass nm-glass-hover rounded-2xl p-5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00E5FF]/25 bg-[#0057FF]/15 text-[#00E5FF]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-sm font-bold text-white sm:text-base">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          SECTION G: EVENT TRACKS
         ===================================================================== */}
      <section
        id="tracks"
        className="border-y border-[#00E5FF]/15 bg-[#04122E]/50 py-20"
      >
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
          <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
            // Tracks &amp; Problem Statements
          </div>
          {tracks.length > 0 ? (
            <div className="mt-10 grid gap-5 text-left sm:grid-cols-2 lg:grid-cols-3">
              {tracks.map((t, i) => (
                <div key={i} className="nm-glass nm-glass-hover rounded-2xl p-6">
                  <div className="font-code text-[10px] font-bold uppercase tracking-widest text-[#00E5FF]">
                    Track 0{i + 1}
                  </div>
                  <h3 className="mt-2 font-display text-lg font-bold text-white">
                    {t.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-300">{t.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="nm-glass nm-selection-box mx-auto mt-8 max-w-3xl rounded-2xl p-10 sm:p-14">
              <div className="font-code text-[11px] uppercase tracking-[0.24em] text-[#00E5FF]">
                Status: Encrypted
              </div>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                THE CHALLENGES
                <br />
                <span className="nm-text-gradient">ARE COMING.</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Tracks and problem statements will be announced soon. Stay tuned — the night will reveal its challenges.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          SECTION H: EVENT TIMELINE
         ===================================================================== */}
      <section id="timeline" className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
        <div className="text-center">
          <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
            // Schedule
          </div>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Event Timeline
          </h2>
        </div>

        <div className="relative mt-12 space-y-5 before:absolute before:left-[18px] before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-[#00E5FF] before:via-[#0057FF] before:to-transparent sm:before:left-1/2">
          {timeline.map((step, i) => {
            const left = i % 2 === 0;
            return (
              <div
                key={`${step.date}-${step.label}`}
                className={`relative flex items-start gap-5 sm:items-center ${
                  left ? "sm:flex-row" : "sm:flex-row-reverse"
                }`}
              >
                <div className="relative z-10 mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#00E5FF]/60 bg-[#020617] font-code text-[11px] font-bold text-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.35)] sm:absolute sm:left-1/2 sm:mt-0 sm:-translate-x-1/2">
                  0{i + 1}
                </div>
                <div
                  className={`nm-glass nm-glass-hover w-full rounded-2xl p-5 sm:w-[calc(50%-34px)] ${
                    left ? "sm:text-right" : "sm:text-left"
                  }`}
                >
                  <div className="font-code text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF]">
                    {step.date}
                  </div>
                  <h3 className="mt-1 font-display text-base font-bold text-white">
                    {step.label}
                  </h3>
                  {step.detail && (
                    <p className="mt-1 text-xs text-slate-400">{step.detail}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          SECTION I: PRIZES
         ===================================================================== */}
      <section
        id="prizes"
        className="relative overflow-hidden border-y border-[#00E5FF]/15 bg-[#04122E]/60 py-20"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,87,255,0.22),transparent_62%)]" />
        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6">
          <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
            // Rewards
          </div>
          <div className="nm-glass nm-neon-border mx-auto mt-6 rounded-3xl p-10 sm:p-14">
            <Trophy className="mx-auto h-12 w-12 text-[#00E5FF] drop-shadow-[0_0_20px_rgba(0,229,255,0.65)]" />
            <div className="mt-5 font-code text-xs font-semibold uppercase tracking-[0.25em] text-slate-300">
              Total Prize Pool
            </div>
            <div className="mt-2 font-display text-6xl font-black tracking-tight nm-text-gradient sm:text-7xl">
              {prizePoolDisplay}
            </div>
            <p className="mx-auto mt-4 max-w-md text-xs text-slate-400 sm:text-sm">
              Prize distribution details will be announced by the organizers.
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION J: RULES & ELIGIBILITY
         ===================================================================== */}
      <section id="rules" className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
        <div>
          <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
            // Guidelines
          </div>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Rules &amp; Eligibility
          </h2>
        </div>

        <ul className="mt-8 space-y-3">
          {rules.map((rule, i) => (
            <li
              key={i}
              className="nm-glass flex items-start gap-4 rounded-xl p-4 text-sm text-slate-200"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#00E5FF]/30 bg-[#0057FF]/15 font-code text-xs font-bold text-[#00E5FF]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="pt-0.5 leading-relaxed">{rule}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* =====================================================================
          SECTION K: FAQ
         ===================================================================== */}
      <section
        id="faq"
        className="border-t border-[#00E5FF]/15 bg-[#04122E]/35 py-20"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="text-center">
            <div className="font-code text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              // FAQ
            </div>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="mt-10">
            <NeonFaqAccordion items={faqs} />
          </div>

          <div className="nm-glass mt-14 rounded-2xl border border-[#00E5FF]/30 p-8 text-center sm:p-10">
            <h3 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
              Ready to Compile?
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-300">
              Create your Team Leader account, register 1–4 members at ₹200/participant, and track your status live.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/signup"
                className="nm-glow-btn inline-flex items-center gap-2 rounded-xl px-7 py-3 text-sm font-bold uppercase tracking-wider text-white"
              >
                Register Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center rounded-xl border border-slate-600 bg-[#020617] px-6 py-3 text-sm font-semibold text-white hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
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
