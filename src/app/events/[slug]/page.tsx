import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Calendar,
  MapPin,
  Users,
  Ticket,
  CheckCircle2,
  Trophy,
  ArrowLeft,
  HelpCircle,
} from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PlaceholderText } from "@/components/PlaceholderText";
import { SampleBadge, StatusBadge } from "@/components/StatusBadge";
import { getEventBySlug, getSettingsMap } from "@/lib/repositories";
import { getAccentClasses } from "@/lib/template";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) notFound();

  const settings = await getSettingsMap();
  const accent = getAccentClasses(settings.accent_color || "indigo");
  const registered = event.registered_teams_count ?? 0;
  const capacityPct = Math.min(100, Math.round((registered / Math.max(1, event.max_teams)) * 100));

  return (
    <PublicShell>
      <div className="bg-slate-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to all events
          </Link>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-200">
              {event.category}
            </span>
            <StatusBadge status={event.registration_open ? event.status : "closed"} />
            {event.is_sample && <SampleBadge label="Sample Record" />}
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {event.title}
          </h1>
          <p className="mt-2 max-w-2xl text-base text-slate-300">{event.tagline}</p>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Calendar className="h-3.5 w-3.5" /> Date
              </div>
              <div className="mt-1 text-sm font-semibold">{event.date_label}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <MapPin className="h-3.5 w-3.5" /> Venue ({event.mode})
              </div>
              <div className="mt-1 text-sm font-semibold">{event.venue}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Users className="h-3.5 w-3.5" /> Team Size
              </div>
              <div className="mt-1 text-sm font-semibold">
                {event.team_size_label} ({event.team_size_min}–{event.team_size_max})
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Ticket className="h-3.5 w-3.5" /> Registration Fee
              </div>
              <div className="mt-1 text-sm font-semibold">{event.registration_fee_label}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-900">About This Event</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
              <PlaceholderText text={event.description} />
            </p>
          </section>

          {event.tracks.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Tracks / Themes</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {event.tracks.map((t, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-sm font-bold text-slate-900">
                      <PlaceholderText text={t.name} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{t.description}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {event.schedule.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Event Schedule</h2>
              <div className="mt-4 space-y-3">
                {event.schedule.map((s, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold">
                        {s.day} · <PlaceholderText text={s.time} />
                      </span>
                      {s.location && <PlaceholderText text={s.location} />}
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900">{s.title}</div>
                    {s.description && (
                      <p className="mt-0.5 text-xs text-slate-600">{s.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {event.rules.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Rules & Guidelines</h2>
              <ul className="mt-4 space-y-3">
                {event.rules.map((r, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        <PlaceholderText text={r.title} />
                      </div>
                      <p className="text-xs text-slate-600">{r.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {event.faqs.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <HelpCircle className="h-5 w-5 text-slate-400" />
                Frequently Asked Questions
              </h2>
              <div className="mt-4 space-y-3">
                {event.faqs.map((f, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-sm font-semibold text-slate-900">{f.question}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{f.answer}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <div className="sticky top-24 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">Registration</h3>
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Capacity</span>
                  <span className="font-semibold text-slate-900">
                    {registered} / {event.max_teams} teams
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${accent.gradient}`}
                    style={{ width: `${capacityPct}%` }}
                  />
                </div>
              </div>

              {event.registration_open && event.status === "published" && registered < event.max_teams ? (
                <Link
                  href={`/register?event=${event.slug}`}
                  className={`mt-5 block w-full rounded-lg px-4 py-2.5 text-center text-sm font-semibold transition ${accent.primary}`}
                >
                  Register Team Now
                </Link>
              ) : (
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-center text-xs font-medium text-slate-600">
                  Registration is currently closed or full.
                </div>
              )}
              <Link
                href="/status"
                className="mt-3 block w-full rounded-lg border border-slate-200 px-4 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Already registered? Check status
              </Link>
            </div>

            {event.prizes.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Trophy className="h-4 w-4 text-amber-500" /> Prizes
                </h3>
                <div className="mt-3 space-y-2.5">
                  {event.prizes.map((p, i) => (
                    <div key={i} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <div className="text-xs font-semibold text-slate-500">
                        {p.rank} · {p.title}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900">
                        <PlaceholderText text={p.amount} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {event.sponsors.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h3 className="text-base font-bold text-slate-900">Sponsors & Partners</h3>
                <div className="mt-3 space-y-2">
                  {event.sponsors.map((s, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-900">
                        <PlaceholderText text={s.name} />
                      </span>
                      <span className="text-slate-500">{s.tier}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </PublicShell>
  );
}
