import { getDb } from "../../db/connection";
import { toPlainArray, toPlainObject } from "../mappers";
import type { PaymentConfigsRepository, PaymentConfigWriteInput } from "../contracts";
import type { PaymentConfigRecord } from "../../types";

export const sqlitePaymentConfigsRepository: PaymentConfigsRepository = {
  async findActiveForEvent(eventId?: number | null): Promise<PaymentConfigRecord | null> {
    const db = getDb();
    if (eventId) {
      const specific = db
        .prepare(
          "SELECT * FROM payment_configs WHERE event_id = ? AND active = 1 ORDER BY id DESC LIMIT 1"
        )
        .get(eventId) as PaymentConfigRecord | undefined;
      if (specific) return toPlainObject(specific);
    }
    const fallback = db
      .prepare(
        "SELECT * FROM payment_configs WHERE event_id IS NULL AND active = 1 ORDER BY id DESC LIMIT 1"
      )
      .get() as PaymentConfigRecord | undefined;
    if (fallback) return toPlainObject(fallback);

    const anyRow = db
      .prepare("SELECT * FROM payment_configs ORDER BY active DESC, id DESC LIMIT 1")
      .get() as PaymentConfigRecord | undefined;
    return anyRow ? toPlainObject(anyRow) : null;
  },

  async listAll(): Promise<PaymentConfigRecord[]> {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM payment_configs ORDER BY active DESC, id ASC")
      .all() as unknown as PaymentConfigRecord[];
    return toPlainArray(rows);
  },

  async upsert(d: PaymentConfigWriteInput): Promise<number> {
    const db = getDb();
    if (d.id !== undefined) {
      const numericId = Number(d.id);
      db.prepare(`
        UPDATE payment_configs
        SET event_id = ?, label = ?, upi_id = ?, upi_payee_name = ?,
            bank_account_name = ?, bank_account_number = ?, bank_ifsc = ?,
            bank_name = ?, instructions = ?, is_dummy = ?, active = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        d.event_id,
        d.label,
        d.upi_id,
        d.upi_payee_name,
        d.bank_account_name,
        d.bank_account_number,
        d.bank_ifsc,
        d.bank_name,
        d.instructions,
        d.is_dummy ? 1 : 0,
        d.active ? 1 : 0,
        numericId
      );
      return numericId;
    }

    const res = db
      .prepare(`
        INSERT INTO payment_configs
          (event_id, label, upi_id, upi_payee_name, bank_account_name, bank_account_number, bank_ifsc, bank_name, instructions, is_dummy, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        d.event_id,
        d.label,
        d.upi_id,
        d.upi_payee_name,
        d.bank_account_name,
        d.bank_account_number,
        d.bank_ifsc,
        d.bank_name,
        d.instructions,
        d.is_dummy ? 1 : 0,
        d.active ? 1 : 0
      );
    return Number(res.lastInsertRowid);
  },
};
