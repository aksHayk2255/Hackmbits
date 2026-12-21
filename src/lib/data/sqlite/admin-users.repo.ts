import { getDb } from "../../db/connection";
import { toPlainArray, toPlainObject } from "../mappers";
import type {
  AdminUsersRepository,
  AdminUserWithHash,
  CreateAdminUserInput,
} from "../contracts";
import type { AdminUser } from "../../types";

export const sqliteAdminUsersRepository: AdminUsersRepository = {
  async countAll(): Promise<number> {
    const db = getDb();
    return (db.prepare("SELECT COUNT(*) as cnt FROM admin_users").get() as { cnt: number }).cnt;
  },

  async listAll(): Promise<AdminUser[]> {
    const db = getDb();
    const rows = db
      .prepare(
        "SELECT id, email, full_name, role, active, last_login_at, created_at FROM admin_users ORDER BY created_at DESC"
      )
      .all() as unknown as AdminUser[];
    return toPlainArray(rows);
  },

  async findById(id): Promise<AdminUser | null> {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT id, email, full_name, role, active, last_login_at, created_at FROM admin_users WHERE id = ?"
      )
      .get(Number(id)) as AdminUser | undefined;
    return row ? toPlainObject(row) : null;
  },

  async findByAuthUserId(): Promise<AdminUser | null> {
    // SQLite provider uses local scrypt sessions rather than Supabase auth.users UUIDs.
    return null;
  },

  async findByEmailWithHash(email: string): Promise<AdminUserWithHash | null> {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT id, email, full_name, role, password_hash, active, last_login_at, created_at FROM admin_users WHERE lower(email) = ?"
      )
      .get(email.toLowerCase()) as AdminUserWithHash | undefined;
    return row ? toPlainObject(row) : null;
  },

  async existsByEmail(email: string): Promise<boolean> {
    const db = getDb();
    return Boolean(
      db.prepare("SELECT id FROM admin_users WHERE lower(email) = ?").get(email.toLowerCase())
    );
  },

  async create(input: CreateAdminUserInput): Promise<number> {
    const db = getDb();
    const res = db
      .prepare(
        "INSERT INTO admin_users (email, full_name, role, password_hash, active) VALUES (?, ?, ?, ?, 1)"
      )
      .run(
        input.email.toLowerCase(),
        input.full_name,
        input.role,
        input.password_hash || ""
      );
    return Number(res.lastInsertRowid);
  },

  async updateActive(id, active: boolean): Promise<void> {
    const db = getDb();
    db.prepare("UPDATE admin_users SET active = ? WHERE id = ?").run(active ? 1 : 0, Number(id));
  },

  async updateRole(id, role): Promise<void> {
    const db = getDb();
    db.prepare("UPDATE admin_users SET role = ? WHERE id = ?").run(role, Number(id));
  },

  async updatePasswordHash(id, passwordHash: string): Promise<void> {
    const db = getDb();
    db.prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?").run(passwordHash, Number(id));
  },

  async updateLastLogin(id): Promise<void> {
    const db = getDb();
    db.prepare("UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?").run(Number(id));
  },

  async linkAuthUserId(): Promise<void> {
    // No-op in SQLite mode; auth_user_id column exists in Supabase PostgreSQL.
  },

  async createSession(params: {
    tokenHash: string;
    userId: number;
    expiresAtSql: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<void> {
    const db = getDb();
    db.prepare("DELETE FROM admin_sessions WHERE expires_at <= datetime('now')").run();
    db.prepare(`
      INSERT INTO admin_sessions (token_hash, user_id, expires_at, ip_address, user_agent)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      params.tokenHash,
      params.userId,
      params.expiresAtSql,
      params.ipAddress.slice(0, 64),
      params.userAgent.slice(0, 255)
    );
    db.prepare("UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?").run(
      params.userId
    );
  },

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    const db = getDb();
    db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(tokenHash);
  },

  async deleteSessionsByUserId(userId: number): Promise<void> {
    const db = getDb();
    db.prepare("DELETE FROM admin_sessions WHERE user_id = ?").run(userId);
  },

  async findAdminByActiveSessionHash(tokenHash: string): Promise<AdminUser | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT u.id, u.email, u.full_name, u.role, u.active, u.last_login_at, u.created_at
        FROM admin_sessions s
        JOIN admin_users u ON u.id = s.user_id
        WHERE s.token_hash = ?
          AND s.expires_at > datetime('now')
          AND u.active = 1
      `)
      .get(tokenHash) as AdminUser | undefined;
    return row ? toPlainObject(row) : null;
  },
};
