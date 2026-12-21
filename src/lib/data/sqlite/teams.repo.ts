import { getDb } from "../../db/connection";
import { toPlainArray, toPlainObject } from "../mappers";
import type { TeamsRepository, TeamWriteInput } from "../contracts";
import type { TeamRecord } from "../../types";

export const sqliteTeamsRepository: TeamsRepository = {
  async findById(id: number): Promise<TeamRecord | null> {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM teams WHERE id = ?")
      .get(id) as TeamRecord | undefined;
    return row ? toPlainObject(row) : null;
  },

  async listByEvent(eventId: number): Promise<TeamRecord[]> {
    const db = getDb();
    return toPlainArray(
      db
        .prepare("SELECT * FROM teams WHERE event_id = ? ORDER BY created_at DESC")
        .all(eventId) as unknown as TeamRecord[]
    );
  },

  async create(input: TeamWriteInput): Promise<number> {
    const db = getDb();
    const res = db
      .prepare(`
        INSERT INTO teams (event_id, team_code, name, institution, track, is_sample)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.event_id,
        input.team_code,
        input.name,
        input.institution,
        input.track,
        input.is_sample ? 1 : 0
      );
    return Number(res.lastInsertRowid);
  },

  async countAll(): Promise<number> {
    const db = getDb();
    return (db.prepare("SELECT COUNT(*) as cnt FROM teams").get() as { cnt: number }).cnt;
  },
};
