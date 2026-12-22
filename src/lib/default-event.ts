import { getDataLayer } from "./data";
import { getSettingsMap } from "./repositories";
import { isPlaceholderValue } from "./template";
import type { ParsedEvent } from "./types";

const DEFAULT_EVENT_SLUG = "main-event";

export function parseNumericFeeFromLabel(label: string | undefined): number {
  if (!label || isPlaceholderValue(label)) return 0;
  const cleaned = label.replace(/,/g, "").trim();
  if (/^free$/i.test(cleaned)) return 0;
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return 0;
  const n = Number(match[1]);
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? n : 0;
}

export function parseTeamSizeFromLabel(label: string | undefined): {
  min: number;
  max: number;
} {
  if (!label || isPlaceholderValue(label)) return { min: 1, max: 4 };
  const rangeMatch = label.match(/(\d+)\s*(?:-|–|to)\s*(\d+)/i);
  if (rangeMatch) {
    const min = Math.max(1, Math.min(20, Number(rangeMatch[1])));
    const max = Math.max(min, Math.min(20, Number(rangeMatch[2])));
    return { min, max };
  }
  const singleMatch = label.match(/(\d+)/);
  if (singleMatch) {
    const n = Math.max(1, Math.min(20, Number(singleMatch[1])));
    return { min: 1, max: n };
  }
  return { min: 1, max: 4 };
}

/**
 * Single-event mode helper:
 * Ensures at least one active, published event row exists so participants can
 * register directly without requiring an administrator to manually create or
 * publish an event first. Mirrors `site_settings` placeholders only.
 */
export async function ensureDefaultEvent(): Promise<ParsedEvent> {
  const repo = getDataLayer();
  const published = await repo.events.listPublished();
  const existingOpen = published.find(
    (e) => e.registration_open && e.status === "published"
  );
  if (existingOpen) return existingOpen;

  const bySlug = await repo.events.findBySlug(DEFAULT_EVENT_SLUG, true);
  if (bySlug) {
    if (bySlug.status === "published" && bySlug.registration_open) {
      return bySlug;
    }
    await repo.events.update(bySlug.id, {
      slug: bySlug.slug,
      title: bySlug.title,
      tagline: bySlug.tagline,
      description: bySlug.description,
      category: bySlug.category,
      status: "published",
      date_label: bySlug.date_label,
      start_at: bySlug.start_at,
      end_at: bySlug.end_at,
      venue: bySlug.venue,
      mode: bySlug.mode,
      team_size_min: bySlug.team_size_min,
      team_size_max: bySlug.team_size_max,
      team_size_label: bySlug.team_size_label,
      registration_fee: bySlug.registration_fee,
      registration_fee_label: bySlug.registration_fee_label,
      max_teams: bySlug.max_teams,
      registration_open: true,
      is_featured: true,
      rules: bySlug.rules,
      schedule: bySlug.schedule,
      prizes: bySlug.prizes,
      sponsors: bySlug.sponsors,
      tracks: bySlug.tracks,
      faqs: bySlug.faqs,
    });
    const refreshed = await repo.events.findById(bySlug.id);
    if (refreshed) return refreshed;
  }

  const settings = await getSettingsMap();
  const feeLabel = settings.registration_fee || "[REGISTRATION_FEE]";
  const sizeLabel = settings.team_size || "[TEAM_SIZE]";
  const { min, max } = parseTeamSizeFromLabel(sizeLabel);
  const fee = parseNumericFeeFromLabel(feeLabel);

  try {
    const newId = await repo.events.create({
      slug: DEFAULT_EVENT_SLUG,
      title: settings.event_name || "[EVENT_NAME]",
      tagline: settings.event_tagline || "[EVENT_TAGLINE]",
      description: settings.event_description || "",
      category: "Hackathon",
      status: "published",
      date_label: settings.event_date || "[EVENT_DATE]",
      start_at: null,
      end_at: null,
      venue: settings.event_venue || "[EVENT_VENUE]",
      mode: "Offline",
      team_size_min: min,
      team_size_max: max,
      team_size_label: sizeLabel,
      registration_fee: fee,
      registration_fee_label: feeLabel,
      max_teams: 500,
      registration_open: true,
      is_featured: true,
      rules: [],
      schedule: [],
      prizes: [],
      sponsors: [],
      tracks: [],
      faqs: [],
    });
    const created = await repo.events.findById(newId);
    if (created) return created;
  } catch {
    // Handle concurrent creation race safely
    const raced = await repo.events.findBySlug(DEFAULT_EVENT_SLUG, true);
    if (raced) return raced;
  }

  throw new Error("Could not initialize default event record.");
}

/**
 * Keeps the auto-managed `main-event` record aligned whenever an admin edits
 * event identity, fee, venue, date, or team size in Site Settings.
 */
export async function syncDefaultEventFromSettings(): Promise<void> {
  const repo = getDataLayer();
  const existing = await repo.events.findBySlug(DEFAULT_EVENT_SLUG, true);
  if (!existing) return;

  const settings = await getSettingsMap();
  const feeLabel = settings.registration_fee || existing.registration_fee_label;
  const sizeLabel = settings.team_size || existing.team_size_label;
  const { min, max } = parseTeamSizeFromLabel(sizeLabel);
  const fee = parseNumericFeeFromLabel(feeLabel);

  await repo.events.update(existing.id, {
    slug: existing.slug,
    title: settings.event_name || existing.title,
    tagline: settings.event_tagline || existing.tagline,
    description: settings.event_description ?? existing.description,
    category: existing.category,
    status: "published",
    date_label: settings.event_date || existing.date_label,
    start_at: existing.start_at,
    end_at: existing.end_at,
    venue: settings.event_venue || existing.venue,
    mode: existing.mode,
    team_size_min: min,
    team_size_max: max,
    team_size_label: sizeLabel,
    registration_fee: fee,
    registration_fee_label: feeLabel,
    max_teams: existing.max_teams,
    registration_open: true,
    is_featured: existing.is_featured,
    rules: existing.rules,
    schedule: existing.schedule,
    prizes: existing.prizes,
    sponsors: existing.sponsors,
    tracks: existing.tracks,
    faqs: existing.faqs,
  });
}
