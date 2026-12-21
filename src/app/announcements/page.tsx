import { Megaphone, Pin } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PlaceholderText } from "@/components/PlaceholderText";
import { SampleBadge, StatusBadge } from "@/components/StatusBadge";
import { getPublishedAnnouncements } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function AnnouncementsPage() {
  const announcements = await getPublishedAnnouncements(100);

  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Megaphone className="h-6 w-6 text-indigo-600" />
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Announcements
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Official updates, schedule notices, and important alerts from the organizers.
        </p>

        {announcements.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
            No announcements published yet.
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {announcements.map((a) => (
              <article
                key={a.id}
                className={`rounded-2xl border bg-white p-6 ${
                  a.pinned ? "border-indigo-200 ring-1 ring-indigo-100" : "border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={a.priority} />
                  {Boolean(a.pinned) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      <Pin className="h-3 w-3" /> Pinned
                    </span>
                  )}
                  {a.event_title && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      <PlaceholderText text={a.event_title} />
                    </span>
                  )}
                  {Boolean(a.is_sample) && <SampleBadge label="Sample" />}
                  <span className="ml-auto text-xs text-slate-400">{a.created_at}</span>
                </div>
                <h2 className="mt-3 text-lg font-bold text-slate-900">
                  <PlaceholderText text={a.title} />
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                  <PlaceholderText text={a.body} />
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
