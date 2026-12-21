import { getDb } from "../../db/connection";
import { toPlainArray } from "../mappers";
import type { AuditLogsRepository, CreateAuditLogInput } from "../contracts";
import type { AuditLogRecord } from "../../types";

export const sqliteAuditLogsRepository: AuditLogsRepository = {
  async listRecent(limit = 150): Promise<AuditLogRecord[]> {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT a.*, u.email AS admin_email
        FROM audit_logs a
        LEFT JOIN admin_users u ON u.id = a.admin_user_id
        ORDER BY a.created_at DESC
        LIMIT ?
      `)
      .all(limit) as unknown as AuditLogRecord[];
    return toPlainArray(rows);
  },

  async create(input: CreateAuditLogInput): Promise<void> {
    const db = getDb();
    db.prepare(`
      INSERT INTO audit_logs (admin_user_id, action, entity_type, entity_id, details_json, ip_address)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      input.admin_user_id,
      input.action,
      input.entity_type,
      String(input.entity_id ?? ""),
      JSON.stringify(input.details ?? {}),
      input.ip_address ?? ""
    );
  },
};
