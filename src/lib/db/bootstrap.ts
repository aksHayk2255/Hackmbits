import type { DatabaseSync } from "node:sqlite";
import { DEFAULT_DUMMY_PAYMENT_CONFIG, DEFAULT_SITE_SETTINGS } from "../template";

/**
 * Production-safe template bootstrap.
 * Inserts ONLY generic placeholder settings and a dummy payment config placeholder
 * when the database is empty. Never inserts fake events, participants, or credentials.
 */
export function bootstrapTemplateDefaults(db: DatabaseSync) {
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO site_settings
      (key, value, category, label, description, input_type, default_placeholder)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const def of DEFAULT_SITE_SETTINGS) {
    let initialValue = def.value;
    if (def.key === "event_name" && process.env.EVENTHUB_INITIAL_EVENT_NAME) {
      initialValue = process.env.EVENTHUB_INITIAL_EVENT_NAME;
    } else if (def.key === "college_name" && process.env.EVENTHUB_INITIAL_COLLEGE_NAME) {
      initialValue = process.env.EVENTHUB_INITIAL_COLLEGE_NAME;
    } else if (def.key === "iedc_name" && process.env.EVENTHUB_INITIAL_IEDC_NAME) {
      initialValue = process.env.EVENTHUB_INITIAL_IEDC_NAME;
    }

    insertSetting.run(
      def.key,
      initialValue,
      def.category,
      def.label,
      def.description,
      def.input_type,
      def.value
    );
  }

  const configCount = db
    .prepare("SELECT COUNT(*) as cnt FROM payment_configs")
    .get() as { cnt: number };

  if (configCount.cnt === 0) {
    db.prepare(`
      INSERT INTO payment_configs
        (event_id, label, upi_id, upi_payee_name, bank_account_name, bank_account_number, bank_ifsc, bank_name, instructions, is_dummy, active)
      VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      DEFAULT_DUMMY_PAYMENT_CONFIG.label,
      DEFAULT_DUMMY_PAYMENT_CONFIG.upi_id,
      DEFAULT_DUMMY_PAYMENT_CONFIG.upi_payee_name,
      DEFAULT_DUMMY_PAYMENT_CONFIG.bank_account_name,
      DEFAULT_DUMMY_PAYMENT_CONFIG.bank_account_number,
      DEFAULT_DUMMY_PAYMENT_CONFIG.bank_ifsc,
      DEFAULT_DUMMY_PAYMENT_CONFIG.bank_name,
      DEFAULT_DUMMY_PAYMENT_CONFIG.instructions,
      DEFAULT_DUMMY_PAYMENT_CONFIG.is_dummy,
      DEFAULT_DUMMY_PAYMENT_CONFIG.active
    );
  }
}
