import Link from "next/link";
import {
  Calendar,
  MapPin,
  Users,
  Ticket,
  ArrowRight,
  Megaphone,
  Trophy,
  CheckCircle2,
  ClipboardCheck,
} from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PlaceholderText } from "@/components/PlaceholderText";
import { SampleBadge, StatusBadge } from "@/components/StatusBadge";
import {
  getPublishedAnnouncements,
  getPublishedEvents,
  getSettingsMap,
} from "@/lib/repositories";
import { getAccentClasses } from "@/lib/template";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [settings, events, announcements] = await Promise.all([
    getSettingsMap(),
    getPublishedEvents(),
    getPublishedAnnouncements(4),
  ]);
  const accent = getAccentClasses(settings.accent_color || "indigo");
  const featured = events[0] ?? null;

  return (
    <PublicShell>
      {/* Hero */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(99,102,241,0.22),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.12),transparent_42%)]" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <div
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${accent.badge}`}
            >
              {settings.hero_badge} · {settings.iedc_name}
            </div>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              {settings.event_name}
            </h1>
            <p className="mt-3 text-lg font-medium text-slate-300 sm:text-xl">
              {settings.event_tagline}
            </p>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
              {settings.event_description}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/register"
                className={`inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold shadow-sm transition ${accent.primary}`}
              >
                Register Your Team
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/events"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:bg-slate-800"
              >
                Explore Events
              </Link>
              <Link
                href="/status"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-800 px-5 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
              >
                Track Registration
              </Link>
            </div>
          </div>

          {/* Key Info Strip */}
          <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Calendar, label: "Date", value: settings.event_date },
              { icon: MapPin, label: "Venue", value: settings.event_venue },
              { icon: Users, label: "Team Size", value: settings.team_size },
              { icon: Ticket, label: "Registration Fee", value: settings.registration_fee },
            ].map(({ icon: Icon, label, value }) => (
              <div
                key={label}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                  <Icon className="h-4 w-4" />
                  {label}
                </div>
                <div className="mt-1.5 text-sm font-semibold text-white">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Announcements */}
      {announcements.length > 0 && (
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Megaphone className={`h-5 w-5 ${accent.text}`} />
                Latest Announcements
              </h2>
              <Link
                href="/announcements"
                className={`text-xs font-semibold hover:underline ${accent.text}`}
              >
                View all
              </Link>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {announcements.map((a) => (
                <article
                  key={a.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={a.priority} />
                    {Boolean(a.pinned) && (
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Pinned
                      </span>
                    )}
                    {Boolean(a.is_sample) && <SampleBadge label="Sample" />}
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{a.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{a.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Events / Tracks */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Events & Tracks
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              All event details, capacity limits, fees, and rules are managed live from the Admin Dashboard.
            </p>
          </div>
          <Link
            href="/events"
            className={`inline-flex items-center gap-1 text-sm font-semibold hover:underline ${accent.text}`}
          >
            All events <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {events.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <h3 className="text-base font-semibold text-slate-900">
              No published events yet
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              This platform is running in clean template mode. Add and publish your first event in{" "}
              <Link href="/admin/events" className={`font-semibold underline ${accent.text}`}>
                Admin Dashboard → Events
              </Link>
              , or run <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">npm run seed:dev</code> for sample records during development.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {events.map((evt) => (
              <div
                key={evt.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-slate-300 hover:shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {evt.category}
                  </span>
                  <StatusBadge status={evt.registration_open ? evt.status : "closed"} />
                  {evt.is_sample && <SampleBadge label="Sample" />}
                </div>
                <h3 className="mt-3 text-lg font-bold text-slate-900">
                  <PlaceholderText text={evt.title} />
                </h3>
                <p className="mt-1.5 flex-1 text-sm text-slate-600">
                  <PlaceholderText text={evt.tagline || evt.description.slice(0, 140)} />
                </p>

                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <PlaceholderText text={evt.date_label} />
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <PlaceholderText text={evt.team_size_label} />
                  </div>
                  <div className="flex items-center gap-2">
                    <Ticket className="h-3.5 w-3.5 text-slate-400" />
                    <PlaceholderText text={evt.registration_fee_label} />
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-2">
                  <Link
                    href={`/events/${evt.slug}`}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    View Details
                  </Link>
                  {evt.registration_open && evt.status === "published" && (
                    <Link
                      href={`/register?event=${evt.slug}`}
                      className={`flex-1 rounded-lg px-3 py-2 text-center text-xs font-semibold transition ${accent.primary}`}
                    >
                      Register
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Featured Event Highlights (Schedule / Prizes / Rules) */}
      {featured &&
        (featured.schedule.length > 0 ||
          featured.prizes.length > 0 ||
          featured.rules.length > 0) && (
          <section className="border-y border-slate-200 bg-white">
            <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
              {featured.schedule.length > 0 && (
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Schedule Preview</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    From <PlaceholderText text={featured.title} />
                  </p>
                  <div className="mt-5 space-y-3">
                    {featured.schedule.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <div className="text-xs font-semibold text-slate-500">
                          {item.day} · <PlaceholderText text={item.time} />
                        </div>
                        <div className="mt-1 text-sm font-bold text-slate-900">
                          {item.title}
                        </div>
                        {item.description && (
                          <div className="mt-0.5 text-xs text-slate-600">
                            {item.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-8">
                {featured.prizes.length > 0 && (
                  <div>
                    <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
                      <Trophy className="h-5 w-5 text-amber-500" />
                      Prizes & Recognition
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {featured.prizes.map((p, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                        >
                          <div className="text-xs font-semibold text-slate-500">
                            {p.rank}
                          </div>
                          <div className="mt-1 text-sm font-bold text-slate-900">
                            {p.title}
                          </div>
                          <div className="mt-2 text-xs font-semibold">
                            <PlaceholderText text={p.amount} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {featured.rules.length > 0 && (
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">
                      Guidelines & Rules
                    </h2>
                    <ul className="mt-4 space-y-2.5">
                      {featured.rules.map((r, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <div>
                            <div className="font-semibold text-slate-900">
                              <PlaceholderText text={r.title} />
                            </div>
                            <div className="text-xs text-slate-600">
                              <PlaceholderText text={r.description} />
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

      {/* How Registration & Manual Payment Verification Works */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Registration & Manual Payment Workflow
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Transparent 3-step verification flow with OCR assistance for event organizers.
              </p>
            </div>
            <Link
              href="/register"
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${accent.primary}`}
            >
              <ClipboardCheck className="h-4 w-4" />
              Start Registration
            </Link>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Register Your Team",
                desc: "Choose an event, enter team details and member roster within allowed size limits, and receive a unique Registration Code.",
              },
              {
                step: "02",
                title: "Submit Payment Proof",
                desc: "For paid events, pay using the configured UPI QR or bank details, upload your receipt screenshot, and enter the transaction reference.",
              },
              {
                step: "03",
                title: "OCR & Organizer Review",
                desc: "Automated OCR extracts receipt fields and flags duplicates or mismatches. Organizers review and approve your registration.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 bg-slate-50 p-5"
              >
                <div className={`text-xs font-bold ${accent.text}`}>STEP {item.step}</div>
                <div className="mt-1 text-sm font-bold text-slate-900">{item.title}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
