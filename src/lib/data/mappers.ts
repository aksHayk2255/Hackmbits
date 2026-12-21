import { safeJsonParse } from "../security";
import type {
  EventFaq,
  EventPrize,
  EventRecord,
  EventRule,
  EventScheduleItem,
  EventSponsor,
  EventTrack,
  OcrFlag,
  ParsedEvent,
} from "../types";

export function toPlainObject<T>(row: T): T {
  if (!row || typeof row !== "object") return row;
  return { ...(row as Record<string, unknown>) } as T;
}

export function toPlainArray<T>(rows: T[]): T[] {
  return rows.map((row) => toPlainObject(row));
}

export function parseEventRecord(
  record: EventRecord,
  registeredCount?: number
): ParsedEvent {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    tagline: record.tagline,
    description: record.description,
    category: record.category,
    status: record.status,
    date_label: record.date_label,
    start_at: record.start_at,
    end_at: record.end_at,
    venue: record.venue,
    mode: record.mode,
    team_size_min: record.team_size_min,
    team_size_max: record.team_size_max,
    team_size_label: record.team_size_label,
    registration_fee: record.registration_fee,
    registration_fee_label: record.registration_fee_label,
    max_teams: record.max_teams,
    registration_open: Boolean(record.registration_open),
    is_featured: Boolean(record.is_featured),
    is_sample: Boolean(record.is_sample),
    rules: safeJsonParse<EventRule[]>(record.rules_json, []),
    schedule: safeJsonParse<EventScheduleItem[]>(record.schedule_json, []),
    prizes: safeJsonParse<EventPrize[]>(record.prizes_json, []),
    sponsors: safeJsonParse<EventSponsor[]>(record.sponsors_json, []),
    tracks: safeJsonParse<EventTrack[]>(record.tracks_json, []),
    faqs: safeJsonParse<EventFaq[]>(record.faqs_json, []),
    created_at: record.created_at,
    updated_at: record.updated_at,
    registered_teams_count: registeredCount,
  };
}

export function parseOcrFlags(raw: string | null | undefined): OcrFlag[] {
  return safeJsonParse<OcrFlag[]>(raw, []);
}
