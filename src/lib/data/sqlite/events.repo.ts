import { getDb } from "../../db/connection";
import { parseEventRecord, toPlainArray } from "../mappers";
import type { EventsRepository, EventWriteInput } from "../contracts";
import type { EventRecord, ParsedEvent } from "../../types";

export const sqliteEventsRepository: EventsRepository = {
  async listPublished(): Promise<ParsedEvent[]> {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT e.*,
          (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled') AS registered_teams_count
        FROM events e
        WHERE e.status IN ('published', 'closed')
        ORDER BY e.is_featured DESC, e.created_at DESC
      `)
      .all() as unknown as Array<EventRecord & { registered_teams_count: number }>;

    return rows.map((row) => parseEventRecord(row, row.registered_teams_count));
  },

  async listAllAdmin(): Promise<ParsedEvent[]> {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT e.*,
          (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled') AS registered_teams_count
        FROM events e
        ORDER BY e.is_featured DESC, e.updated_at DESC
      `)
      .all() as unknown as Array<EventRecord & { registered_teams_count: number }>;

    return rows.map((row) => parseEventRecord(row, row.registered_teams_count));
  },

  async listRaw(): Promise<EventRecord[]> {
    const db = getDb();
    return toPlainArray(db.prepare("SELECT * FROM events").all() as unknown as EventRecord[]);
  },

  async findBySlug(slug: string, includeUnpublished = false): Promise<ParsedEvent | null> {
    const db = getDb();
    const sql = includeUnpublished
      ? `SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled') AS registered_teams_count FROM events e WHERE e.slug = ?`
      : `SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled') AS registered_teams_count FROM events e WHERE e.slug = ? AND e.status IN ('published', 'closed')`;
    const row = db.prepare(sql).get(slug) as
      | (EventRecord & { registered_teams_count: number })
      | undefined;
    return row ? parseEventRecord(row, row.registered_teams_count) : null;
  },

  async findById(id: number): Promise<ParsedEvent | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT e.*,
          (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled') AS registered_teams_count
        FROM events e WHERE e.id = ?
      `)
      .get(id) as (EventRecord & { registered_teams_count: number }) | undefined;
    return row ? parseEventRecord(row, row.registered_teams_count) : null;
  },

  async existsBySlug(slug: string, excludeId?: number): Promise<boolean> {
    const db = getDb();
    const row = excludeId
      ? db.prepare("SELECT id FROM events WHERE slug = ? AND id != ?").get(slug, excludeId)
      : db.prepare("SELECT id FROM events WHERE slug = ?").get(slug);
    return Boolean(row);
  },

  async existsById(id: number): Promise<boolean> {
    const db = getDb();
    return Boolean(db.prepare("SELECT id FROM events WHERE id = ?").get(id));
  },

  async create(d: EventWriteInput): Promise<number> {
    const db = getDb();
    const result = db
      .prepare(`
        INSERT INTO events (
          slug, title, tagline, description, category, status, date_label, start_at, end_at,
          venue, mode, team_size_min, team_size_max, team_size_label, registration_fee,
          registration_fee_label, max_teams, registration_open, rules_json, schedule_json,
          prizes_json, sponsors_json, tracks_json, faqs_json, is_featured, is_sample
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `)
      .run(
        d.slug,
        d.title,
        d.tagline,
        d.description,
        d.category,
        d.status,
        d.date_label,
        d.start_at || null,
        d.end_at || null,
        d.venue,
        d.mode,
        d.team_size_min,
        d.team_size_max,
        d.team_size_label,
        d.registration_fee,
        d.registration_fee_label,
        d.max_teams,
        d.registration_open ? 1 : 0,
        JSON.stringify(d.rules),
        JSON.stringify(d.schedule),
        JSON.stringify(d.prizes),
        JSON.stringify(d.sponsors),
        JSON.stringify(d.tracks),
        JSON.stringify(d.faqs),
        d.is_featured ? 1 : 0
      );
    return Number(result.lastInsertRowid);
  },

  async update(id: number, d: EventWriteInput): Promise<boolean> {
    const db = getDb();
    const res = db
      .prepare(`
        UPDATE events SET
          slug = ?, title = ?, tagline = ?, description = ?, category = ?, status = ?,
          date_label = ?, start_at = ?, end_at = ?, venue = ?, mode = ?,
          team_size_min = ?, team_size_max = ?, team_size_label = ?,
          registration_fee = ?, registration_fee_label = ?, max_teams = ?,
          registration_open = ?, rules_json = ?, schedule_json = ?,
          prizes_json = ?, sponsors_json = ?, tracks_json = ?, faqs_json = ?,
          is_featured = ?, updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(
        d.slug,
        d.title,
        d.tagline,
        d.description,
        d.category,
        d.status,
        d.date_label,
        d.start_at || null,
        d.end_at || null,
        d.venue,
        d.mode,
        d.team_size_min,
        d.team_size_max,
        d.team_size_label,
        d.registration_fee,
        d.registration_fee_label,
        d.max_teams,
        d.registration_open ? 1 : 0,
        JSON.stringify(d.rules),
        JSON.stringify(d.schedule),
        JSON.stringify(d.prizes),
        JSON.stringify(d.sponsors),
        JSON.stringify(d.tracks),
        JSON.stringify(d.faqs),
        d.is_featured ? 1 : 0,
        id
      );
    return res.changes > 0;
  },

  async delete(id: number): Promise<boolean> {
    const db = getDb();
    return db.prepare("DELETE FROM events WHERE id = ?").run(id).changes > 0;
  },

  async countAll(): Promise<number> {
    const db = getDb();
    return (db.prepare("SELECT COUNT(*) as cnt FROM events").get() as { cnt: number }).cnt;
  },
};
