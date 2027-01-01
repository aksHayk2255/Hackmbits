import { env } from "./env";
import {
  getEventBySlug,
  getPublishedAnnouncements,
  getPublishedEvents,
  getSettingsMap,
} from "./repositories";
import type { AnnouncementRecord, ParsedEvent } from "./types";

export interface PublicSsrData {
  settings: Record<string, string>;
  events: ParsedEvent[];
  announcements: AnnouncementRecord[];
}

const EMPTY_DATA: PublicSsrData = {
  settings: {},
  events: [],
  announcements: [],
};

/**
 * Loads public settings, published events, and announcements for SSR pages.
 * - When `BACKEND_ORIGIN` is set (Vercel frontend-only mode), fetches from
 *   Render's public `/api/public/overview` endpoint — ZERO DB secrets required on Vercel.
 * - Otherwise (local dev / Render), queries repositories directly with safe fallbacks
 *   so public pages never crash with HTTP 500.
 */
export async function fetchPublicSsrData(): Promise<PublicSsrData> {
  const backendOrigin = env.backendOrigin;
  if (backendOrigin) {
    try {
      const res = await fetch(`${backendOrigin}/api/public/overview`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as Partial<PublicSsrData>;
        return {
          settings: json.settings && typeof json.settings === "object" ? json.settings : {},
          events: Array.isArray(json.events) ? json.events : [],
          announcements: Array.isArray(json.announcements) ? json.announcements : [],
        };
      }
    } catch {
      // Fall through to safe direct read / empty defaults
    }
    return EMPTY_DATA;
  }

  const [settings, events, announcements] = await Promise.all([
    getSettingsMap().catch(() => ({} as Record<string, string>)),
    getPublishedEvents().catch(() => [] as ParsedEvent[]),
    getPublishedAnnouncements(100).catch(() => [] as AnnouncementRecord[]),
  ]);

  return { settings, events, announcements };
}

export async function fetchPublicEventBySlug(slug: string): Promise<{
  event: ParsedEvent | null;
  settings: Record<string, string>;
}> {
  const backendOrigin = env.backendOrigin;
  if (backendOrigin) {
    const data = await fetchPublicSsrData();
    return {
      event: data.events.find((e) => e.slug === slug) ?? null,
      settings: data.settings,
    };
  }

  const [event, settings] = await Promise.all([
    getEventBySlug(slug).catch(() => null),
    getSettingsMap().catch(() => ({} as Record<string, string>)),
  ]);
  return { event, settings };
}
