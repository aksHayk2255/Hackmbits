import { getDataLayer, parseEventRecord } from "./data";
import { scanPlaceholders } from "./template";
import type {
  AnnouncementRecord,
  EntityId,
  EventRecord,
  ParsedEvent,
  PaymentConfigRecord,
  PlaceholderIssue,
  SiteSetting,
} from "./types";

/**
 * Facade module delegating to the centralized async DataLayer.
 * Business logic (placeholder scanning, readiness report) stays here,
 * decoupled from the underlying database adapter (SQLite now, Supabase in Phase B).
 */
export const parseEvent = (
  record: EventRecord,
  registeredCount?: number
): ParsedEvent => parseEventRecord(record, registeredCount);

export async function getAllSettings(): Promise<SiteSetting[]> {
  return getDataLayer().siteSettings.listAll();
}

export async function getSettingsMap(): Promise<Record<string, string>> {
  return getDataLayer().siteSettings.getMap();
}

export async function getPublishedEvents(): Promise<ParsedEvent[]> {
  return getDataLayer().events.listPublished();
}

export async function getAllEventsAdmin(): Promise<ParsedEvent[]> {
  return getDataLayer().events.listAllAdmin();
}

export async function getEventBySlug(
  slug: string,
  includeUnpublished = false
): Promise<ParsedEvent | null> {
  return getDataLayer().events.findBySlug(slug, includeUnpublished);
}

export async function getEventById(id: EntityId): Promise<ParsedEvent | null> {
  return getDataLayer().events.findById(id);
}

export async function getPublishedAnnouncements(
  limit = 20
): Promise<AnnouncementRecord[]> {
  return getDataLayer().announcements.listPublished(limit);
}

export async function getActivePaymentConfig(
  eventId?: EntityId | null
): Promise<PaymentConfigRecord | null> {
  return getDataLayer().paymentConfigs.findActiveForEvent(eventId);
}

export async function getSampleCounts() {
  return getDataLayer().system.getSampleCounts();
}

export async function getTemplateReadinessReport(): Promise<{
  issues: PlaceholderIssue[];
  hasDummyPaymentConfig: boolean;
  sampleTotal: number;
  isProductionReady: boolean;
}> {
  const data = getDataLayer();
  const [settings, events, configs, counts] = await Promise.all([
    data.siteSettings.listAll(),
    data.events.listRaw(),
    data.paymentConfigs.listAll(),
    data.system.getSampleCounts(),
  ]);

  const issues = scanPlaceholders(settings, events, configs);
  const hasDummyPaymentConfig = configs.some(
    (c) => c.active === 1 && c.is_dummy === 1
  );
  const sampleTotal = Object.values(counts).reduce(
    (acc, c) => acc + c.sample,
    0
  );

  return {
    issues,
    hasDummyPaymentConfig,
    sampleTotal,
    isProductionReady:
      issues.length === 0 && !hasDummyPaymentConfig && sampleTotal === 0,
  };
}
