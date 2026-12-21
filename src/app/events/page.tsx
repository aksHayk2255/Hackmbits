import Link from "next/link";
import { Calendar, MapPin, Users, Ticket } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PlaceholderText } from "@/components/PlaceholderText";
import { SampleBadge, StatusBadge } from "@/components/StatusBadge";
import { getPublishedEvents, getSettingsMap } from "@/lib/repositories";
import { getAccentClasses } from "@/lib/template";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const [settings, events] = await Promise.all([
    getSettingsMap(),
    getPublishedEvents(),
  ]);
  const accent = getAccentClasses(settings.accent_color || "indigo");

  return (
    <PublicShell>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              All Events
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Browse published events hosted under <PlaceholderText text={settings.event_name} />.
            </p>
          </div>
          <Link
            href="/register"
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${accent.primary}`}
          >
            Register Team
          </Link>
        </div>

        {events.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-sm font-medium text-slate-800">No published events found.</p>
            <p className="mt-1 text-xs text-slate-500">
              Create and publish events from the Admin Dashboard.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {events.map((evt) => (
              <article
                key={evt.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {evt.category}
                  </span>
                  <StatusBadge status={evt.registration_open ? evt.status : "closed"} />
                  {evt.is_sample && <SampleBadge label="Sample" />}
                </div>
                <h2 className="mt-3 text-lg font-bold text-slate-900">
                  <PlaceholderText text={evt.title} />
                </h2>
                <p className="mt-1.5 flex-1 text-sm text-slate-600">
                  <PlaceholderText text={evt.tagline || evt.description.slice(0, 140)} />
                </p>

                <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <PlaceholderText text={evt.date_label} />
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <PlaceholderText text={evt.venue} /> · {evt.mode}
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <PlaceholderText text={evt.team_size_label} />
                  </div>
                  <div className="flex items-center gap-2">
                    <Ticket className="h-3.5 w-3.5 text-slate-400" />
                    <PlaceholderText text={evt.registration_fee_label} />
                  </div>
                </dl>

                <div className="mt-4 text-[11px] text-slate-500">
                  {evt.registered_teams_count ?? 0} / {evt.max_teams} teams registered
                </div>

                <div className="mt-4 flex gap-2">
                  <Link
                    href={`/events/${evt.slug}`}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Details
                  </Link>
                  {evt.registration_open && evt.status === "published" && (
                    <Link
                      href={`/register?event=${evt.slug}`}
                      className={`flex-1 rounded-lg px-3 py-2 text-center text-xs font-semibold ${accent.primary}`}
                    >
                      Register
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
