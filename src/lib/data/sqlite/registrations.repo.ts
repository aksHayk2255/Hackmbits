import { getDb, runInTransaction } from "../../db/connection";
import { toPlainArray, toPlainObject } from "../mappers";
import type {
  AdminRegistrationFilters,
  AdminRegistrationRow,
  RegisterTeamAtomicInput,
  RegisterTeamAtomicResult,
  RegistrationExportRow,
  RegistrationLeaderMatch,
  RegistrationPaymentInfoRow,
  RegistrationsRepository,
  RegistrationStatusLookupRow,
} from "../contracts";
import type { EntityId, RegistrationStatus } from "../../types";

export const sqliteRegistrationsRepository: RegistrationsRepository = {
  async countActiveByEvent(eventId: number): Promise<number> {
    const db = getDb();
    return (
      db
        .prepare(
          "SELECT COUNT(*) as cnt FROM registrations WHERE event_id = ? AND status != 'cancelled'"
        )
        .get(eventId) as { cnt: number }
    ).cnt;
  },

  async countAllNonCancelled(): Promise<number> {
    const db = getDb();
    return (
      db
        .prepare("SELECT COUNT(*) as cnt FROM registrations WHERE status != 'cancelled'")
        .get() as { cnt: number }
    ).cnt;
  },

  async getLiveCounts() {
    const db = getDb();
    const activeRegistrations = (
      db
        .prepare(
          "SELECT COUNT(*) as cnt FROM registrations WHERE status != 'cancelled' AND review_status != 'declined'"
        )
        .get() as { cnt: number }
    ).cnt;
    const activeTeams = (
      db
        .prepare(
          "SELECT COUNT(DISTINCT team_id) as cnt FROM registrations WHERE status != 'cancelled' AND review_status != 'declined'"
        )
        .get() as { cnt: number }
    ).cnt;
    const activeParticipants = (
      db
        .prepare(`
          SELECT COUNT(*) as cnt
          FROM participants p
          JOIN registrations r ON r.team_id = p.team_id
          WHERE r.status != 'cancelled' AND r.review_status != 'declined'
        `)
        .get() as { cnt: number }
    ).cnt;
    return { activeRegistrations, activeTeams, activeParticipants };
  },

  async findPaymentInfoByCode(code: string): Promise<RegistrationPaymentInfoRow | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT
          r.id, r.registration_code, r.event_id, r.team_id, r.status, r.amount_due, r.payment_required,
          r.is_sample, r.created_at,
          e.title AS event_title, e.slug AS event_slug, e.registration_fee_label,
          t.name AS team_name, t.team_code,
          (SELECT COUNT(*) FROM participants p WHERE p.team_id = r.team_id) AS member_count
        FROM registrations r
        JOIN events e ON e.id = r.event_id
        JOIN teams t ON t.id = r.team_id
        WHERE upper(r.registration_code) = ?
      `)
      .get(code.toUpperCase()) as RegistrationPaymentInfoRow | undefined;
    return row ? toPlainObject(row) : null;
  },

  async findByCodeAndLeaderEmail(
    code: string,
    leaderEmail: string
  ): Promise<RegistrationLeaderMatch | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT r.id, r.registration_code, r.event_id, r.team_id, r.status, r.amount_due, r.payment_required
        FROM registrations r
        JOIN participants p ON p.team_id = r.team_id AND p.role = 'leader'
        WHERE upper(r.registration_code) = ? AND lower(p.email) = ?
        LIMIT 1
      `)
      .get(code.toUpperCase(), leaderEmail.toLowerCase()) as
      | RegistrationLeaderMatch
      | undefined;
    return row ? toPlainObject(row) : null;
  },

  async findStatusLookup(
    code: string,
    leaderEmail: string
  ): Promise<RegistrationStatusLookupRow | null> {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT
          r.id, r.registration_code, r.status,
          r.review_status, r.review_reason, r.review_decided_at,
          r.amount_due, r.payment_required, r.created_at, r.updated_at,
          r.is_sample,
          e.title AS event_title, e.slug AS event_slug, e.date_label, e.venue,
          t.id AS team_id, t.team_code, t.name AS team_name, t.institution, t.track
        FROM registrations r
        JOIN events e ON e.id = r.event_id
        JOIN teams t ON t.id = r.team_id
        JOIN participants p ON p.team_id = t.id AND p.role = 'leader'
        WHERE upper(r.registration_code) = ? AND lower(p.email) = ?
        LIMIT 1
      `)
      .get(code.toUpperCase(), leaderEmail.toLowerCase()) as
      | RegistrationStatusLookupRow
      | undefined;
    return row
      ? toPlainObject({
          ...row,
          review_status: row.review_status || "pending",
          review_reason: row.review_reason || "",
          review_decided_at: row.review_decided_at ?? null,
        })
      : null;
  },

  async listAdmin(filters: AdminRegistrationFilters): Promise<AdminRegistrationRow[]> {
    const where: string[] = [];
    const params: Array<string | number> = [];

    if (filters.eventId !== undefined && filters.eventId !== null) {
      where.push("r.event_id = ?");
      params.push(Number(filters.eventId));
    }
    if (filters.status && filters.status !== "all") {
      where.push("r.status = ?");
      params.push(filters.status);
    }
    if (filters.reviewStatus && filters.reviewStatus !== "all") {
      where.push("r.review_status = ?");
      params.push(filters.reviewStatus);
    }
    if (filters.sample === "only") {
      where.push("r.is_sample = 1");
    } else if (filters.sample === "exclude") {
      where.push("r.is_sample = 0");
    }
    if (filters.search) {
      where.push(
        "(lower(r.registration_code) LIKE ? OR lower(t.name) LIKE ? OR lower(t.team_code) LIKE ? OR EXISTS (SELECT 1 FROM participants px WHERE px.team_id = t.id AND (lower(px.email) LIKE ? OR lower(px.full_name) LIKE ?)))"
      );
      const like = `%${filters.search.toLowerCase()}%`;
      params.push(like, like, like, like, like);
    }

    const db = getDb();
    const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    const paginationSql =
      filters.limit && filters.limit > 0
        ? `LIMIT ${Math.min(500, Math.floor(filters.limit))} OFFSET ${Math.max(0, Math.floor(filters.offset || 0))}`
        : "";
    const rows = db
      .prepare(`
        SELECT
          r.id, r.registration_code, r.event_id, r.team_id, r.status,
          r.review_status, r.review_reason, r.review_decided_by, r.review_decided_at,
          (SELECT au.full_name FROM admin_users au WHERE au.id = r.review_decided_by LIMIT 1) AS review_decided_by_name,
          r.amount_due, r.payment_required, r.notes, r.is_sample,
          r.created_at, r.updated_at, r.reviewed_at,
          e.title AS event_title,
          t.team_code, t.name AS team_name, t.institution, t.track,
          (SELECT COUNT(*) FROM participants p WHERE p.team_id = t.id) AS member_count,
          (SELECT p.email FROM participants p WHERE p.team_id = t.id AND p.role = 'leader' LIMIT 1) AS leader_email,
          (SELECT p.full_name FROM participants p WHERE p.team_id = t.id AND p.role = 'leader' LIMIT 1) AS leader_name,
          (SELECT p.phone FROM participants p WHERE p.team_id = t.id AND p.role = 'leader' LIMIT 1) AS leader_phone,
          (SELECT ps.verification_status FROM payment_submissions ps WHERE ps.registration_id = r.id ORDER BY ps.created_at DESC LIMIT 1) AS latest_payment_status
        FROM registrations r
        JOIN events e ON e.id = r.event_id
        JOIN teams t ON t.id = r.team_id
        ${whereClause}
        ORDER BY r.created_at DESC
        ${paginationSql}
      `)
      .all(...params) as unknown as Array<Omit<AdminRegistrationRow, "members">>;

    const getMembers = db.prepare(
      "SELECT id, full_name, email, phone, institution, department, year_of_study, role FROM participants WHERE team_id = ? ORDER BY role DESC, id ASC"
    );

    return rows.map((row) => ({
      ...toPlainObject(row),
      review_status: row.review_status || "pending",
      review_reason: row.review_reason || "",
      review_decided_by: row.review_decided_by ?? null,
      review_decided_by_name: row.review_decided_by_name ?? null,
      review_decided_at: row.review_decided_at ?? null,
      review_schema_ready: true,
      members: toPlainArray(
        getMembers.all(row.team_id) as unknown as AdminRegistrationRow["members"]
      ),
    }));
  },

  async listRecentSummary(limit = 6): Promise<Array<Record<string, unknown>>> {
    const db = getDb();
    return toPlainArray(
      db
        .prepare(`
          SELECT r.id, r.registration_code, r.status, r.amount_due, r.is_sample, r.created_at,
                 e.title AS event_title, t.name AS team_name
          FROM registrations r
          JOIN events e ON e.id = r.event_id
          JOIN teams t ON t.id = r.team_id
          ORDER BY r.created_at DESC
          LIMIT ?
        `)
        .all(limit) as Array<Record<string, unknown>>
    );
  },

  async listForCsvExport(): Promise<RegistrationExportRow[]> {
    const db = getDb();
    return toPlainArray(
      db
        .prepare(`
          SELECT
            r.registration_code,
            e.title AS event_title,
            t.team_code,
            t.name AS team_name,
            t.institution,
            t.track,
            r.status,
            r.amount_due,
            r.is_sample,
            p.full_name AS leader_name,
            p.email AS leader_email,
            p.phone AS leader_phone,
            (SELECT COUNT(*) FROM participants p2 WHERE p2.team_id = t.id) AS member_count,
            r.created_at
          FROM registrations r
          JOIN events e ON e.id = r.event_id
          JOIN teams t ON t.id = r.team_id
          LEFT JOIN participants p ON p.team_id = t.id AND p.role = 'leader'
          ORDER BY r.created_at DESC
        `)
        .all() as unknown as RegistrationExportRow[]
    );
  },

  async registerTeamAtomic(input: RegisterTeamAtomicInput): Promise<RegisterTeamAtomicResult> {
    const db = getDb();
    return runInTransaction(db, () => {
      const currentCount = db
        .prepare(
          "SELECT COUNT(*) as cnt FROM registrations WHERE event_id = ? AND status != 'cancelled'"
        )
        .get(input.event_id) as { cnt: number };

      if (currentCount.cnt >= input.max_teams) {
        throw new Error("CAPACITY_FULL");
      }

      const initialStatus: RegistrationStatus = input.payment_required
        ? "pending_payment"
        : "verified";

      const teamInsert = db
        .prepare(`
          INSERT INTO teams (event_id, team_code, name, institution, track, is_sample)
          VALUES (?, ?, ?, ?, ?, 0)
        `)
        .run(input.event_id, input.team_code, input.team_name, input.institution, input.track);
      const teamId = Number(teamInsert.lastInsertRowid);

      const insertMember = db.prepare(`
        INSERT INTO participants
          (team_id, event_id, full_name, email, phone, institution, department, year_of_study, role, is_sample)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `);

      input.members.forEach((member, idx) => {
        insertMember.run(
          teamId,
          input.event_id,
          member.full_name,
          member.email.toLowerCase(),
          member.phone,
          member.institution,
          member.department,
          member.year_of_study,
          idx === 0 ? "leader" : "member"
        );
      });

      const regInsert = db
        .prepare(`
          INSERT INTO registrations
            (registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample)
          VALUES (?, ?, ?, ?, ?, ?, '', 0)
        `)
        .run(
          input.registration_code,
          input.event_id,
          teamId,
          initialStatus,
          input.amount_due,
          input.payment_required ? 1 : 0
        );

      return {
        team_id: teamId,
        registration_id: Number(regInsert.lastInsertRowid),
        registration_code: input.registration_code,
        team_code: input.team_code,
        status: initialStatus,
        payment_required: input.payment_required,
        amount_due: input.amount_due,
        leader_email: input.members[0].email.toLowerCase(),
      };
    });
  },

  async updateStatus(
    id: number,
    status: RegistrationStatus,
    notes: string,
    reviewedBy: number
  ): Promise<boolean> {
    const db = getDb();
    const res = db
      .prepare(`
        UPDATE registrations
        SET status = ?, notes = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(status, notes, reviewedBy, id);
    return res.changes > 0;
  },

  async decideReview(input: {
    id: EntityId;
    decision: "approved" | "declined";
    reason: string;
    decidedBy: EntityId;
  }): Promise<{ ok: true } | { ok: false; code: "NOT_FOUND" | "ALREADY_DECIDED" | "SCHEMA_MISSING" }> {
    const db = getDb();
    const numericId = Number(input.id);
    const existing = db
      .prepare("SELECT id, review_status FROM registrations WHERE id = ?")
      .get(numericId) as { id: number; review_status: string } | undefined;
    if (!existing) return { ok: false, code: "NOT_FOUND" };
    if (existing.review_status !== "pending") return { ok: false, code: "ALREADY_DECIDED" };

    // Conditional update prevents concurrent duplicate decisions and NEVER touches payment status
    const res = db
      .prepare(`
        UPDATE registrations
        SET review_status = ?, review_reason = ?, review_decided_by = ?, review_decided_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ? AND review_status = 'pending'
      `)
      .run(input.decision, input.reason, Number(input.decidedBy), numericId);
    if (res.changes === 0) return { ok: false, code: "ALREADY_DECIDED" };
    return { ok: true };
  },

  async deleteCascadeById(id: EntityId) {
    const db = getDb();
    const numericId = Number(id);
    const existing = db
      .prepare(`
        SELECT r.id, r.team_id, r.registration_code, t.name AS team_name
        FROM registrations r
        JOIN teams t ON t.id = r.team_id
        WHERE r.id = ?
      `)
      .get(numericId) as
      | { id: number; team_id: number; registration_code: string; team_name: string }
      | undefined;

    if (!existing) return { deleted: false, screenshot_paths: [] };

    const shots = db
      .prepare("SELECT screenshot_path FROM payment_submissions WHERE registration_id = ?")
      .all(numericId) as Array<{ screenshot_path: string }>;
    const screenshotPaths = shots
      .map((s) => s.screenshot_path)
      .filter((p) => Boolean(p && p.trim()));

    // Deleting the parent team cascades participants, registrations, and payment_submissions
    db.prepare("DELETE FROM teams WHERE id = ?").run(existing.team_id);

    return {
      deleted: true,
      registration_code: existing.registration_code,
      team_name: existing.team_name,
      screenshot_paths: screenshotPaths,
    };
  },
};
