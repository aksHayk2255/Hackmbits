import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRecord, ParsedEvent } from "../../types";
import type { SupabaseEventRow } from "../../supabase/types";

export interface PostgrestLikeError {
  code?: string;
  message: string;
  details?: string | null;
  hint?: string | null;
}

/**
 * Translates PostgreSQL/Supabase errors into consistent domain error messages.
 * Preserves RPC error tags (CAPACITY_FULL, DUPLICATE_APPROVED_UTR, etc.).
 */
export function throwMappedSupabaseError(
  context: string,
  error: PostgrestLikeError | null
): never {
  if (!error) {
    throw new Error(`${context}: Unknown database error.`);
  }
  const msg = error.message || "Database operation failed.";
  const knownCodes = [
    "CAPACITY_FULL",
    "EVENT_NOT_OPEN",
    "EVENT_NOT_FOUND",
    "INVALID_TEAM_SIZE",
    "DUPLICATE_MEMBER_EMAIL",
    "DUPLICATE_REGISTRATION_EMAIL",
    "REGISTRATION_DISABLED_GLOBALLY",
    "REJECTION_REASON_REQUIRED",
    "FORBIDDEN_REVIEWER",
    "PAYMENT_SUBMISSION_NOT_FOUND",
    "REGISTRATION_NOT_FOUND",
    "REGISTRATION_CANCELLED",
    "ALREADY_APPROVED",
    "REGISTRATION_ALREADY_VERIFIED",
    "DUPLICATE_APPROVED_UTR",
    "DUPLICATE_APPROVED_SCREENSHOT",
  ];
  for (const tag of knownCodes) {
    if (msg.includes(tag)) {
      const err = new Error(tag);
      (err as Error & { detail?: string; code?: string }).detail = msg;
      (err as Error & { detail?: string; code?: string }).code = error.code;
      throw err;
    }
  }
  const wrapped = new Error(`${context}: ${msg}`);
  (wrapped as Error & { code?: string }).code = error.code;
  throw wrapped;
}

export function mapSupabaseEventRow(
  row: SupabaseEventRow,
  registeredTeamsCount?: number
): ParsedEvent {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    tagline: row.tagline || "",
    description: row.description || "",
    category: row.category,
    status: row.status,
    date_label: row.date_label,
    start_at: row.start_at,
    end_at: row.end_at,
    venue: row.venue,
    mode: row.mode,
    team_size_min: row.team_size_min,
    team_size_max: row.team_size_max,
    team_size_label: row.team_size_label,
    registration_fee: Number(row.registration_fee),
    registration_fee_label: row.registration_fee_label,
    max_teams: row.max_teams,
    registration_open: Boolean(row.registration_open),
    is_featured: Boolean(row.is_featured),
    is_sample: Boolean(row.is_sample),
    rules: Array.isArray(row.rules) ? row.rules : [],
    schedule: Array.isArray(row.schedule) ? row.schedule : [],
    prizes: Array.isArray(row.prizes) ? row.prizes : [],
    sponsors: Array.isArray(row.sponsors) ? row.sponsors : [],
    tracks: Array.isArray(row.tracks) ? row.tracks : [],
    faqs: Array.isArray(row.faqs) ? row.faqs : [],
    created_at: row.created_at,
    updated_at: row.updated_at,
    registered_teams_count: registeredTeamsCount,
  };
}

export function mapSupabaseEventToRawRecord(row: SupabaseEventRow): EventRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    tagline: row.tagline || "",
    description: row.description || "",
    category: row.category,
    status: row.status,
    date_label: row.date_label,
    start_at: row.start_at,
    end_at: row.end_at,
    venue: row.venue,
    mode: row.mode,
    team_size_min: row.team_size_min,
    team_size_max: row.team_size_max,
    team_size_label: row.team_size_label,
    registration_fee: Number(row.registration_fee),
    registration_fee_label: row.registration_fee_label,
    max_teams: row.max_teams,
    registration_open: row.registration_open ? 1 : 0,
    rules_json: JSON.stringify(row.rules ?? []),
    schedule_json: JSON.stringify(row.schedule ?? []),
    prizes_json: JSON.stringify(row.prizes ?? []),
    sponsors_json: JSON.stringify(row.sponsors ?? []),
    tracks_json: JSON.stringify(row.tracks ?? []),
    faqs_json: JSON.stringify(row.faqs ?? []),
    is_featured: row.is_featured ? 1 : 0,
    is_sample: row.is_sample ? 1 : 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function countNonCancelledByEventMap(
  client: SupabaseClient,
  eventIds: string[]
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (eventIds.length === 0) return counts;

  const { data, error } = await client
    .from("registrations")
    .select("event_id")
    .in("event_id", eventIds)
    .neq("status", "cancelled");

  if (error) {
    throwMappedSupabaseError("registrations.countByEvent", error);
  }
  for (const row of (data || []) as Array<{ event_id: string }>) {
    counts.set(row.event_id, (counts.get(row.event_id) || 0) + 1);
  }
  return counts;
}
