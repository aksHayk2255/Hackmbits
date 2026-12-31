import { getDb, runInTransaction } from "../../db/connection";
import { parseOcrFlags, toPlainArray, toPlainObject } from "../mappers";
import type {
  AdminPaymentSubmissionView,
  CreatePaymentSubmissionInput,
  PaymentForOcrRow,
  PaymentScreenshotRow,
  PaymentsRepository,
  PublicSubmissionSummary,
  UpdatePaymentOcrInput,
} from "../contracts";
import type { VerificationStatus } from "../../types";

export const sqlitePaymentsRepository: PaymentsRepository = {
  async listAdmin(statusFilter = "all"): Promise<AdminPaymentSubmissionView[]> {
    const where = statusFilter !== "all" ? "WHERE ps.verification_status = ?" : "";
    const params = statusFilter !== "all" ? [statusFilter] : [];

    const db = getDb();
    const rows = db
      .prepare(`
        SELECT
          ps.*,
          r.registration_code,
          r.amount_due AS expected_amount,
          r.status AS registration_status,
          r.team_id AS _team_id,
          e.title AS event_title,
          t.name AS team_name,
          t.team_code,
          (SELECT p.email FROM participants p WHERE p.team_id = t.id AND p.role = 'leader' LIMIT 1) AS leader_email,
          (SELECT p.full_name FROM participants p WHERE p.team_id = t.id AND p.role = 'leader' LIMIT 1) AS leader_name,
          (SELECT p.phone FROM participants p WHERE p.team_id = t.id AND p.role = 'leader' LIMIT 1) AS leader_phone,
          (SELECT COUNT(*) FROM participants p WHERE p.team_id = t.id) AS member_count,
          au.full_name AS reviewer_name
        FROM payment_submissions ps
        JOIN registrations r ON r.id = ps.registration_id
        JOIN events e ON e.id = r.event_id
        JOIN teams t ON t.id = r.team_id
        LEFT JOIN admin_users au ON au.id = ps.reviewed_by
        ${where}
        ORDER BY
          CASE ps.verification_status
            WHEN 'flagged' THEN 0
            WHEN 'pending' THEN 1
            WHEN 'rejected' THEN 2
            ELSE 3
          END,
          ps.created_at DESC
      `)
      .all(...params) as unknown as Array<Record<string, unknown>>;

    const memberStmt = db.prepare(
      "SELECT id, full_name, email, phone, institution, department, role FROM participants WHERE team_id = ? ORDER BY CASE role WHEN 'leader' THEN 0 ELSE 1 END, id ASC"
    );

    return rows.map((row) => {
      const teamId = row._team_id as number;
      const members = toPlainArray(
        memberStmt.all(teamId) as Array<{
          id: number;
          full_name: string;
          email: string;
          phone: string;
          institution: string;
          department: string;
          role: "leader" | "member";
        }>
      );
      const cleanRow = { ...row };
      delete cleanRow._team_id;
      return {
        ...(cleanRow as unknown as Omit<
          AdminPaymentSubmissionView,
          "is_sample" | "has_screenshot" | "ocr_flags"
        >),
        member_count: Number(row.member_count || members.length),
        members,
        is_sample: Boolean(row.is_sample),
        has_screenshot: Boolean(row.screenshot_path),
        ocr_flags: parseOcrFlags(row.ocr_flags_json as string),
      };
    });
  },

  async listPendingQueueSummary(limit = 6): Promise<Array<Record<string, unknown>>> {
    const db = getDb();
    return toPlainArray(
      db
        .prepare(`
          SELECT ps.id, ps.transaction_ref, ps.amount_claimed, ps.ocr_match_score,
                 ps.verification_status, ps.is_sample, ps.created_at,
                 r.registration_code, t.name AS team_name, e.title AS event_title
          FROM payment_submissions ps
          JOIN registrations r ON r.id = ps.registration_id
          JOIN teams t ON t.id = r.team_id
          JOIN events e ON e.id = r.event_id
          WHERE ps.verification_status IN ('pending', 'flagged')
          ORDER BY CASE ps.verification_status WHEN 'flagged' THEN 0 ELSE 1 END, ps.created_at ASC
          LIMIT ?
        `)
        .all(limit) as Array<Record<string, unknown>>
    );
  },

  async listPublicSummaryByRegistration(
    registrationId: number
  ): Promise<PublicSubmissionSummary[]> {
    const db = getDb();
    return toPlainArray(
      db
        .prepare(`
          SELECT id, method, transaction_ref, amount_claimed, paid_at_label, ocr_status,
                 ocr_match_score, verification_status,
                 CASE WHEN verification_status IN ('rejected', 'flagged') THEN admin_notes ELSE '' END AS rejection_reason,
                 created_at, reviewed_at
          FROM payment_submissions
          WHERE registration_id = ?
          ORDER BY created_at DESC
        `)
        .all(registrationId) as unknown as PublicSubmissionSummary[]
    );
  },

  async findForOcr(id: number): Promise<PaymentForOcrRow | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT ps.id, ps.registration_id, r.event_id, r.amount_due,
               ps.transaction_ref, ps.amount_claimed, ps.screenshot_path, ps.screenshot_sha256
        FROM payment_submissions ps
        JOIN registrations r ON r.id = ps.registration_id
        WHERE ps.id = ?
      `)
      .get(id) as PaymentForOcrRow | undefined;
    return row ? toPlainObject(row) : null;
  },

  async findScreenshot(id: number): Promise<PaymentScreenshotRow | null> {
    const db = getDb();
    const row = db
      .prepare("SELECT screenshot_path, screenshot_mime FROM payment_submissions WHERE id = ?")
      .get(id) as PaymentScreenshotRow | undefined;
    return row ? toPlainObject(row) : null;
  },

  async findByIdBasic(id: number): Promise<{ id: number; registration_id: number } | null> {
    const db = getDb();
    const row = db
      .prepare("SELECT id, registration_id FROM payment_submissions WHERE id = ?")
      .get(id) as { id: number; registration_id: number } | undefined;
    return row ? toPlainObject(row) : null;
  },

  async countDuplicateTransactionRef(
    transactionRef: string,
    excludeRegistrationId: number
  ): Promise<number> {
    const db = getDb();
    return (
      db
        .prepare(
          "SELECT COUNT(*) as cnt FROM payment_submissions WHERE upper(transaction_ref) = ? AND registration_id != ?"
        )
        .get(transactionRef.toUpperCase(), excludeRegistrationId) as { cnt: number }
    ).cnt;
  },

  async countDuplicateScreenshotHash(
    sha256: string,
    excludeRegistrationId: number
  ): Promise<number> {
    if (!sha256) return 0;
    const db = getDb();
    return (
      db
        .prepare(
          "SELECT COUNT(*) as cnt FROM payment_submissions WHERE screenshot_sha256 = ? AND registration_id != ?"
        )
        .get(sha256, excludeRegistrationId) as { cnt: number }
    ).cnt;
  },

  async countPendingOrFlagged(): Promise<number> {
    const db = getDb();
    return (
      db
        .prepare(
          "SELECT COUNT(*) as cnt FROM payment_submissions WHERE verification_status IN ('pending', 'flagged')"
        )
        .get() as { cnt: number }
    ).cnt;
  },

  async sumApprovedAmount(): Promise<number> {
    const db = getDb();
    return (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount_claimed), 0) as total FROM payment_submissions WHERE verification_status = 'approved'"
        )
        .get() as { total: number }
    ).total;
  },

  async createSubmissionAndMarkRegistration(
    input: CreatePaymentSubmissionInput
  ): Promise<number> {
    const db = getDb();
    return runInTransaction(db, () => {
      const insert = db
        .prepare(`
          INSERT INTO payment_submissions (
            registration_id, payment_config_id, method, transaction_ref, amount_claimed, payer_name, paid_at_label,
            screenshot_path, screenshot_mime, screenshot_size, screenshot_sha256,
            ocr_status, ocr_raw_text, ocr_extracted_ref, ocr_extracted_amount, ocr_extracted_upi, ocr_extracted_date,
            ocr_confidence, ocr_match_score, ocr_flags_json, verification_status, admin_notes, is_sample
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0)
        `)
        .run(
          input.registration_id,
          input.payment_config_id,
          input.method,
          input.transaction_ref,
          input.amount_claimed,
          input.payer_name,
          input.paid_at_label,
          input.screenshot_path,
          input.screenshot_mime,
          input.screenshot_size,
          input.screenshot_sha256,
          input.ocr_status,
          input.ocr_raw_text,
          input.ocr_extracted_ref,
          input.ocr_extracted_amount,
          input.ocr_extracted_upi,
          input.ocr_extracted_date,
          input.ocr_confidence,
          input.ocr_match_score,
          JSON.stringify(input.ocr_flags),
          input.verification_status
        );

      db.prepare(
        "UPDATE registrations SET status = 'payment_submitted', updated_at = datetime('now') WHERE id = ?"
      ).run(input.registration_id);

      return Number(insert.lastInsertRowid);
    });
  },

  async updateOcrResult(id: number, input: UpdatePaymentOcrInput): Promise<boolean> {
    const db = getDb();
    const res = db
      .prepare(`
        UPDATE payment_submissions
        SET ocr_status = ?, ocr_raw_text = ?, ocr_extracted_ref = ?, ocr_extracted_amount = ?,
            ocr_extracted_upi = ?, ocr_extracted_date = ?, ocr_confidence = ?,
            ocr_match_score = ?, ocr_flags_json = ?, updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(
        input.ocr_status,
        input.ocr_raw_text,
        input.ocr_extracted_ref,
        input.ocr_extracted_amount,
        input.ocr_extracted_upi,
        input.ocr_extracted_date,
        input.ocr_confidence,
        input.ocr_match_score,
        JSON.stringify(input.ocr_flags),
        id
      );
    return res.changes > 0;
  },

  async reviewPaymentAtomic(input: {
    submission_id: number;
    registration_id: number;
    verification_status: VerificationStatus;
    admin_notes: string;
    reviewed_by: number;
  }): Promise<void> {
    const db = getDb();
    runInTransaction(db, () => {
      db.prepare(`
        UPDATE payment_submissions
        SET verification_status = ?, admin_notes = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(
        input.verification_status,
        input.admin_notes,
        input.reviewed_by,
        input.submission_id
      );

      if (input.verification_status === "approved") {
        db.prepare(`
          UPDATE registrations
          SET status = 'verified', reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
          WHERE id = ?
        `).run(input.reviewed_by, input.registration_id);
      } else if (input.verification_status === "rejected") {
        db.prepare(`
          UPDATE registrations
          SET status = 'rejected', notes = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
          WHERE id = ?
        `).run(input.admin_notes, input.reviewed_by, input.registration_id);
      }
    });
  },
};
