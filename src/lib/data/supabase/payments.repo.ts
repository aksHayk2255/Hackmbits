import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntityId, VerificationStatus } from "../../types";
import type {
  AdminPaymentSubmissionView,
  CreatePaymentSubmissionInput,
  PaymentForOcrRow,
  PaymentScreenshotRow,
  PaymentsRepository,
  PublicSubmissionSummary,
  UpdatePaymentOcrInput,
} from "../contracts";
import type { SupabasePaymentSubmissionRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

interface JoinedSubmission extends SupabasePaymentSubmissionRow {
  registrations: {
    registration_code: string;
    amount_due: number | string;
    status: string;
    team_id: string;
    teams: { name: string; team_code: string; events: { title: string } | null } | null;
  } | null;
  admin_profiles: { full_name: string } | null;
}

const STATUS_PRIORITY: Record<string, number> = {
  flagged: 0,
  pending: 1,
  rejected: 2,
  approved: 3,
};

export function createSupabasePaymentsRepository(
  getClient: () => SupabaseClient
): PaymentsRepository {
  return {
    async listAdmin(statusFilter = "all"): Promise<AdminPaymentSubmissionView[]> {
      const client = getClient();
      let query = client
        .from("payment_submissions")
        .select(
          "*, registrations(registration_code, amount_due, status, team_id, teams(name, team_code, events(title))), admin_profiles(full_name)"
        )
        .order("created_at", { ascending: false });

      if (statusFilter && statusFilter !== "all") {
        query = query.eq("verification_status", statusFilter);
      }

      const { data, error } = await query;
      if (error) throwMappedSupabaseError("payments.listAdmin", error);
      const rows = (data || []) as unknown as JoinedSubmission[];

      const teamIds = Array.from(
        new Set(rows.map((r) => r.registrations?.team_id).filter(Boolean) as string[])
      );
      const membersByTeam = new Map<
        string,
        Array<{
          id: string;
          full_name: string;
          email: string;
          phone: string;
          institution: string;
          department: string;
          role: "leader" | "member";
        }>
      >();
      if (teamIds.length > 0) {
        const { data: parts, error: lErr } = await client
          .from("participants")
          .select("id, team_id, full_name, email, phone, institution, department, role")
          .in("team_id", teamIds)
          .order("role", { ascending: true });
        if (lErr) throwMappedSupabaseError("payments.listMembers", lErr);
        for (const p of (parts || []) as Array<{
          id: string;
          team_id: string;
          full_name: string;
          email: string;
          phone: string;
          institution: string;
          department: string;
          role: "leader" | "member";
        }>) {
          const list = membersByTeam.get(p.team_id) || [];
          list.push({
            id: p.id,
            full_name: p.full_name,
            email: p.email,
            phone: p.phone || "",
            institution: p.institution || "",
            department: p.department || "",
            role: p.role,
          });
          membersByTeam.set(p.team_id, list);
        }
      }

      rows.sort((a, b) => {
        const pa = STATUS_PRIORITY[a.verification_status] ?? 9;
        const pb = STATUS_PRIORITY[b.verification_status] ?? 9;
        if (pa !== pb) return pa - pb;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      return rows.map((row) => {
        const teamId = row.registrations?.team_id || "";
        const members = membersByTeam.get(teamId) || [];
        const leader = members.find((m) => m.role === "leader") || members[0];
        const ocrFlags = Array.isArray(row.ocr_flags) ? row.ocr_flags : [];
        return {
          id: row.id,
          registration_id: row.registration_id,
          payment_config_id: row.payment_config_id,
          registration_code: row.registrations?.registration_code || "",
          expected_amount: Number(row.registrations?.amount_due ?? 0),
          registration_status: row.registrations?.status || "",
          event_title: row.registrations?.teams?.events?.title || "",
          team_name: row.registrations?.teams?.name || "",
          team_code: row.registrations?.teams?.team_code || "",
          leader_email: leader?.email ?? null,
          leader_name: leader?.full_name ?? null,
          leader_phone: leader?.phone ?? null,
          member_count: members.length,
          members,
          reviewer_name: row.admin_profiles?.full_name ?? null,
          method: row.method,
          transaction_ref: row.transaction_ref,
          amount_claimed: Number(row.amount_claimed),
          payer_name: row.payer_name || "",
          paid_at_label: row.paid_at_label || "",
          screenshot_path: row.screenshot_path || "",
          screenshot_mime: row.screenshot_mime || "",
          screenshot_size: Number(row.screenshot_size || 0),
          screenshot_sha256: row.screenshot_sha256 || "",
          has_screenshot: Boolean(row.screenshot_path),
          ocr_status: row.ocr_status,
          ocr_raw_text: row.ocr_raw_text || "",
          ocr_extracted_ref: row.ocr_extracted_ref || "",
          ocr_extracted_amount:
            row.ocr_extracted_amount !== null && row.ocr_extracted_amount !== undefined
              ? Number(row.ocr_extracted_amount)
              : null,
          ocr_extracted_upi: row.ocr_extracted_upi || "",
          ocr_extracted_date: row.ocr_extracted_date || "",
          ocr_confidence: Number(row.ocr_confidence || 0),
          ocr_match_score: Number(row.ocr_match_score || 0),
          ocr_flags_json: JSON.stringify(ocrFlags),
          ocr_flags: ocrFlags,
          verification_status: row.verification_status,
          admin_notes: row.admin_notes || "",
          reviewed_by: row.reviewed_by,
          reviewed_at: row.reviewed_at,
          is_sample: Boolean(row.is_sample),
          created_at: row.created_at,
          updated_at: row.updated_at,
        };
      });
    },

    async listPendingQueueSummary(limit = 6): Promise<Array<Record<string, unknown>>> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .select(
          "id, transaction_ref, amount_claimed, ocr_match_score, verification_status, is_sample, created_at, registrations(registration_code, teams(name, events(title)))"
        )
        .in("verification_status", ["pending", "flagged"])
        .order("created_at", { ascending: true })
        .limit(limit * 2);

      if (error) throwMappedSupabaseError("payments.listPendingQueueSummary", error);
      const rows = (data || []) as unknown as JoinedSubmission[];
      rows.sort((a, b) => {
        const pa = a.verification_status === "flagged" ? 0 : 1;
        const pb = b.verification_status === "flagged" ? 0 : 1;
        return pa - pb;
      });
      return rows.slice(0, limit).map((ps) => ({
        id: ps.id,
        transaction_ref: ps.transaction_ref,
        amount_claimed: Number(ps.amount_claimed),
        ocr_match_score: Number(ps.ocr_match_score),
        verification_status: ps.verification_status,
        is_sample: ps.is_sample ? 1 : 0,
        created_at: ps.created_at,
        registration_code: ps.registrations?.registration_code || "",
        team_name: ps.registrations?.teams?.name || "",
        event_title: ps.registrations?.teams?.events?.title || "",
      }));
    },

    async listPublicSummaryByRegistration(
      registrationId: EntityId
    ): Promise<PublicSubmissionSummary[]> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .select(
          "id, method, transaction_ref, amount_claimed, paid_at_label, ocr_status, ocr_match_score, verification_status, admin_notes, created_at, reviewed_at"
        )
        .eq("registration_id", String(registrationId))
        .order("created_at", { ascending: false });

      if (error) throwMappedSupabaseError("payments.listPublicSummaryByRegistration", error);
      return ((data || []) as Array<Record<string, unknown>>).map((row) => ({
        id: row.id as string,
        method: row.method as PublicSubmissionSummary["method"],
        transaction_ref: String(row.transaction_ref),
        amount_claimed: Number(row.amount_claimed),
        paid_at_label: String(row.paid_at_label || ""),
        ocr_status: row.ocr_status as PublicSubmissionSummary["ocr_status"],
        ocr_match_score: Number(row.ocr_match_score || 0),
        verification_status:
          row.verification_status as PublicSubmissionSummary["verification_status"],
        rejection_reason:
          row.verification_status === "rejected" || row.verification_status === "flagged"
            ? String(row.admin_notes || "")
            : "",
        created_at: String(row.created_at),
        reviewed_at: (row.reviewed_at as string | null) ?? null,
      }));
    },

    async findForOcr(id: EntityId): Promise<PaymentForOcrRow | null> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .select(
          "id, registration_id, transaction_ref, amount_claimed, screenshot_path, screenshot_sha256, registrations(event_id, amount_due)"
        )
        .eq("id", String(id))
        .maybeSingle();

      if (error) throwMappedSupabaseError("payments.findForOcr", error);
      if (!data) return null;
      const row = data as unknown as {
        id: string;
        registration_id: string;
        transaction_ref: string;
        amount_claimed: number | string;
        screenshot_path: string;
        screenshot_sha256: string;
        registrations: { event_id: string; amount_due: number | string } | null;
      };
      return {
        id: row.id,
        registration_id: row.registration_id,
        event_id: row.registrations?.event_id || "",
        amount_due: Number(row.registrations?.amount_due ?? 0),
        transaction_ref: row.transaction_ref,
        amount_claimed: Number(row.amount_claimed),
        screenshot_path: row.screenshot_path,
        screenshot_sha256: row.screenshot_sha256,
      };
    },

    async findScreenshot(id: EntityId): Promise<PaymentScreenshotRow | null> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .select("screenshot_path, screenshot_mime")
        .eq("id", String(id))
        .maybeSingle();
      if (error) throwMappedSupabaseError("payments.findScreenshot", error);
      return (data as PaymentScreenshotRow | null) ?? null;
    },

    async findByIdBasic(
      id: EntityId
    ): Promise<{ id: EntityId; registration_id: EntityId } | null> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .select("id, registration_id")
        .eq("id", String(id))
        .maybeSingle();
      if (error) throwMappedSupabaseError("payments.findByIdBasic", error);
      return (data as { id: string; registration_id: string } | null) ?? null;
    },

    async countDuplicateTransactionRef(
      transactionRef: string,
      excludeRegistrationId: EntityId
    ): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("payment_submissions")
        .select("id", { count: "exact", head: true })
        .ilike("transaction_ref", transactionRef.trim())
        .neq("registration_id", String(excludeRegistrationId));
      if (error) throwMappedSupabaseError("payments.countDuplicateTransactionRef", error);
      return count || 0;
    },

    async countDuplicateScreenshotHash(
      sha256: string,
      excludeRegistrationId: EntityId
    ): Promise<number> {
      if (!sha256) return 0;
      const client = getClient();
      const { count, error } = await client
        .from("payment_submissions")
        .select("id", { count: "exact", head: true })
        .eq("screenshot_sha256", sha256)
        .neq("registration_id", String(excludeRegistrationId));
      if (error) throwMappedSupabaseError("payments.countDuplicateScreenshotHash", error);
      return count || 0;
    },

    async countPendingOrFlagged(): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("payment_submissions")
        .select("id", { count: "exact", head: true })
        .in("verification_status", ["pending", "flagged"]);
      if (error) throwMappedSupabaseError("payments.countPendingOrFlagged", error);
      return count || 0;
    },

    async sumApprovedAmount(): Promise<number> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .select("amount_claimed")
        .eq("verification_status", "approved");
      if (error) throwMappedSupabaseError("payments.sumApprovedAmount", error);
      return ((data || []) as Array<{ amount_claimed: number | string }>).reduce(
        (sum, row) => sum + Number(row.amount_claimed || 0),
        0
      );
    },

    async createSubmissionAndMarkRegistration(
      input: CreatePaymentSubmissionInput
    ): Promise<string> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .insert({
          registration_id: String(input.registration_id),
          payment_config_id: input.payment_config_id
            ? String(input.payment_config_id)
            : null,
          method: input.method,
          transaction_ref: input.transaction_ref,
          amount_claimed: input.amount_claimed,
          payer_name: input.payer_name,
          paid_at_label: input.paid_at_label,
          screenshot_path: input.screenshot_path,
          screenshot_mime: input.screenshot_mime,
          screenshot_size: input.screenshot_size,
          screenshot_sha256: input.screenshot_sha256,
          ocr_status: input.ocr_status,
          ocr_raw_text: input.ocr_raw_text,
          ocr_extracted_ref: input.ocr_extracted_ref,
          ocr_extracted_amount: input.ocr_extracted_amount,
          ocr_extracted_upi: input.ocr_extracted_upi,
          ocr_extracted_date: input.ocr_extracted_date,
          ocr_confidence: input.ocr_confidence,
          ocr_match_score: input.ocr_match_score,
          ocr_flags: input.ocr_flags,
          verification_status: input.verification_status,
          admin_notes: "",
          is_sample: false,
        })
        .select("id")
        .single();

      if (error) throwMappedSupabaseError("payments.createSubmission", error);
      const submissionId = (data as { id: string }).id;

      const { error: regErr } = await client
        .from("registrations")
        .update({ status: "payment_submitted" })
        .eq("id", String(input.registration_id));
      if (regErr) throwMappedSupabaseError("payments.markRegistrationSubmitted", regErr);

      return submissionId;
    },

    async updateOcrResult(id: EntityId, input: UpdatePaymentOcrInput): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_submissions")
        .update({
          ocr_status: input.ocr_status,
          ocr_raw_text: input.ocr_raw_text,
          ocr_extracted_ref: input.ocr_extracted_ref,
          ocr_extracted_amount: input.ocr_extracted_amount,
          ocr_extracted_upi: input.ocr_extracted_upi,
          ocr_extracted_date: input.ocr_extracted_date,
          ocr_confidence: input.ocr_confidence,
          ocr_match_score: input.ocr_match_score,
          ocr_flags: input.ocr_flags,
        })
        .eq("id", String(id))
        .select("id");

      if (error) throwMappedSupabaseError("payments.updateOcrResult", error);
      return Boolean(data && data.length > 0);
    },

    async reviewPaymentAtomic(input: {
      submission_id: EntityId;
      registration_id: EntityId;
      verification_status: VerificationStatus;
      admin_notes: string;
      reviewed_by: EntityId;
      ip_address?: string;
    }): Promise<void> {
      const client = getClient();
      const { error } = await client.rpc("review_payment_atomic", {
        p_submission_id: String(input.submission_id),
        p_verification_status: input.verification_status,
        p_admin_notes: input.admin_notes,
        p_reviewed_by: String(input.reviewed_by),
        p_ip_address: input.ip_address || "",
      });

      if (error) throwMappedSupabaseError("payments.reviewPaymentAtomic", error);
    },
  };
}
