import { getDb } from "../../db/connection";
import { toPlainObject } from "../mappers";
import type {
  CreateParticipantAccountInput,
  ParticipantAccount,
  ParticipantAccountWithHash,
  ParticipantAuthRepository,
} from "../contracts";
import type { EntityId } from "../../types";

export const sqliteParticipantAuthRepository: ParticipantAuthRepository = {
  async findByEmailWithHash(email: string): Promise<ParticipantAccountWithHash | null> {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM participant_accounts WHERE lower(email) = ? LIMIT 1")
      .get(email.trim().toLowerCase()) as ParticipantAccountWithHash | undefined;
    return row ? toPlainObject({ ...row, active: Boolean(row.active) }) : null;
  },

  async findById(id: EntityId): Promise<ParticipantAccount | null> {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT id, full_name, email, phone, college, active, last_login_at, created_at, updated_at FROM participant_accounts WHERE id = ?"
      )
      .get(Number(id)) as ParticipantAccount | undefined;
    return row ? toPlainObject({ ...row, active: Boolean(row.active) }) : null;
  },

  async existsByEmail(email: string): Promise<boolean> {
    const db = getDb();
    return Boolean(
      db
        .prepare("SELECT id FROM participant_accounts WHERE lower(email) = ? LIMIT 1")
        .get(email.trim().toLowerCase())
    );
  },

  async create(input: CreateParticipantAccountInput): Promise<EntityId> {
    const db = getDb();
    const res = db
      .prepare(`
        INSERT INTO participant_accounts (full_name, email, phone, college, password_hash, active)
        VALUES (?, ?, ?, ?, ?, 1)
      `)
      .run(
        input.full_name,
        input.email.trim().toLowerCase(),
        input.phone,
        input.college,
        input.password_hash
      );
    return Number(res.lastInsertRowid);
  },

  async updateProfile(id, input): Promise<void> {
    const db = getDb();
    db.prepare(`
      UPDATE participant_accounts
      SET full_name = ?, phone = ?, college = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(input.full_name, input.phone, input.college, Number(id));
  },

  async createSession(params): Promise<void> {
    const db = getDb();
    db.prepare("DELETE FROM participant_sessions WHERE expires_at <= datetime('now')").run();
    const expiresSql = params.expiresAtIso.replace("T", " ").slice(0, 19);
    db.prepare(`
      INSERT INTO participant_sessions (token_hash, participant_id, expires_at, ip_address, user_agent)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      params.tokenHash,
      Number(params.participantId),
      expiresSql,
      params.ipAddress.slice(0, 64),
      params.userAgent.slice(0, 255)
    );
    db.prepare("UPDATE participant_accounts SET last_login_at = datetime('now') WHERE id = ?").run(
      Number(params.participantId)
    );
  },

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    const db = getDb();
    db.prepare("DELETE FROM participant_sessions WHERE token_hash = ?").run(tokenHash);
  },

  async findBySessionTokenHash(tokenHash: string): Promise<ParticipantAccount | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT pa.id, pa.full_name, pa.email, pa.phone, pa.college, pa.active, pa.last_login_at, pa.created_at, pa.updated_at
        FROM participant_sessions ps
        JOIN participant_accounts pa ON pa.id = ps.participant_id
        WHERE ps.token_hash = ?
          AND ps.expires_at > datetime('now')
          AND pa.active = 1
        LIMIT 1
      `)
      .get(tokenHash) as ParticipantAccount | undefined;
    return row ? toPlainObject({ ...row, active: Boolean(row.active) }) : null;
  },

  async findTeamByLeaderAccount(participantId, leaderEmail) {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT r.id AS registration_id, r.registration_code, r.team_id, r.event_id,
               r.status, r.review_status, r.review_reason, r.amount_due, r.payment_required
        FROM registrations r
        JOIN participants p ON p.team_id = r.team_id AND p.role = 'leader'
        WHERE lower(p.email) = ?
        ORDER BY r.created_at DESC
        LIMIT 1
      `)
      .get(leaderEmail.trim().toLowerCase()) as
      | {
          registration_id: number;
          registration_code: string;
          team_id: number;
          event_id: number;
          status: string;
          review_status: "pending" | "approved" | "declined";
          review_reason: string;
          amount_due: number;
          payment_required: number;
        }
      | undefined;
    void participantId;
    return row ? toPlainObject(row) : null;
  },
};
