import { getDb } from "../../db/connection";
import { toPlainArray, toPlainObject } from "../mappers";
import type { AnnouncementsRepository, AnnouncementWriteInput } from "../contracts";
import type { AnnouncementRecord } from "../../types";

export const sqliteAnnouncementsRepository: AnnouncementsRepository = {
  async listPublished(limit = 20): Promise<AnnouncementRecord[]> {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT a.*, e.title AS event_title
        FROM announcements a
        LEFT JOIN events e ON e.id = a.event_id
        WHERE a.published = 1
        ORDER BY a.pinned DESC, a.created_at DESC
        LIMIT ?
      `)
      .all(limit) as unknown as AnnouncementRecord[];
    return toPlainArray(rows);
  },

  async listAllAdmin(): Promise<AnnouncementRecord[]> {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT a.*, e.title AS event_title
        FROM announcements a
        LEFT JOIN events e ON e.id = a.event_id
        ORDER BY a.pinned DESC, a.created_at DESC
      `)
      .all() as unknown as AnnouncementRecord[];
    return toPlainArray(rows);
  },

  async findById(id: number): Promise<AnnouncementRecord | null> {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM announcements WHERE id = ?")
      .get(id) as AnnouncementRecord | undefined;
    return row ? toPlainObject(row) : null;
  },

  async create(input: AnnouncementWriteInput): Promise<AnnouncementRecord> {
    const db = getDb();
    const res = db
      .prepare(`
        INSERT INTO announcements (event_id, title, body, priority, published, pinned, is_sample)
        VALUES (?, ?, ?, ?, ?, ?, 0)
      `)
      .run(
        input.event_id,
        input.title,
        input.body,
        input.priority,
        input.published ? 1 : 0,
        input.pinned ? 1 : 0
      );
    const created = db
      .prepare("SELECT * FROM announcements WHERE id = ?")
      .get(Number(res.lastInsertRowid)) as unknown as AnnouncementRecord;
    return toPlainObject(created);
  },

  async update(id: number, input: AnnouncementWriteInput): Promise<AnnouncementRecord | null> {
    const db = getDb();
    const res = db
      .prepare(`
        UPDATE announcements
        SET event_id = ?, title = ?, body = ?, priority = ?, published = ?, pinned = ?, updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(
        input.event_id,
        input.title,
        input.body,
        input.priority,
        input.published ? 1 : 0,
        input.pinned ? 1 : 0,
        id
      );
    if (res.changes === 0) return null;
    const row = db
      .prepare("SELECT * FROM announcements WHERE id = ?")
      .get(id) as unknown as AnnouncementRecord;
    return toPlainObject(row);
  },

  async delete(id: number): Promise<boolean> {
    const db = getDb();
    return db.prepare("DELETE FROM announcements WHERE id = ?").run(id).changes > 0;
  },
};
