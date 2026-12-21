import { getDb } from "../../db/connection";
import { toPlainArray, toPlainObject } from "../mappers";
import type { ParticipantsRepository, ParticipantWriteInput } from "../contracts";
import type { ParticipantRecord } from "../../types";

export const sqliteParticipantsRepository: ParticipantsRepository = {
  async listByTeam(teamId: number): Promise<ParticipantRecord[]> {
    const db = getDb();
    return toPlainArray(
      db
        .prepare("SELECT * FROM participants WHERE team_id = ? ORDER BY role DESC, id ASC")
        .all(teamId) as unknown as ParticipantRecord[]
    );
  },

  async listPublicRosterByTeam(teamId: number) {
    const db = getDb();
    return toPlainArray(
      db
        .prepare(
          "SELECT full_name, role, institution, department, year_of_study FROM participants WHERE team_id = ? ORDER BY role DESC, id ASC"
        )
        .all(teamId) as unknown as Array<{
        full_name: string;
        role: "leader" | "member";
        institution: string;
        department: string;
        year_of_study: string;
      }>
    );
  },

  async findActiveByEventAndEmail(
    eventId: number,
    email: string
  ): Promise<{ id: number } | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT p.id FROM participants p
        JOIN registrations r ON r.team_id = p.team_id
        WHERE p.event_id = ? AND lower(p.email) = ? AND r.status != 'cancelled'
        LIMIT 1
      `)
      .get(eventId, email.toLowerCase()) as { id: number } | undefined;
    return row ? toPlainObject(row) : null;
  },

  async create(input: ParticipantWriteInput): Promise<number> {
    const db = getDb();
    const res = db
      .prepare(`
        INSERT INTO participants
          (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.team_id,
        input.event_id,
        input.full_name,
        input.email.toLowerCase(),
        input.phone,
        input.institution,
        input.department,
        input.year_of_study,
        input.role,
        input.is_sample ? 1 : 0
      );
    return Number(res.lastInsertRowid);
  },

  async countAll(): Promise<number> {
    const db = getDb();
    return (db.prepare("SELECT COUNT(*) as cnt FROM participants").get() as { cnt: number }).cnt;
  },
};
