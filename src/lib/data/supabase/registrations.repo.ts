import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntityId, RegistrationReviewStatus, RegistrationStatus } from "../../types";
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
import { throwMappedSupabaseError } from "./helpers";

interface JoinedRegistration {
  id: string;
  registration_code: string;
  event_id: string;
  team_id: string;
  status: RegistrationStatus;
  review_status?: RegistrationReviewStatus;
  review_reason?: string;
  review_decided_by?: string | null;
  review_decided_at?: string | null;
  amount_due: number | string;
  payment_required: boolean;
  notes: string;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  teams: {
    team_code: string;
    name: string;
    institution: string;
    track: string;
    events: {
      title: string;
      slug: string;
      date_label: string;
      venue: string;
      registration_fee_label: string;
    } | null;
  } | null;
}

export function createSupabaseRegistrationsRepository(
  getClient: () => SupabaseClient
): RegistrationsRepository {
  return {
    async countActiveByEvent(eventId: EntityId): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("registrations")
        .select("id", { count: "exact", head: true })
        .eq("event_id", String(eventId))
        .neq("status", "cancelled");
      if (error) throwMappedSupabaseError("registrations.countActiveByEvent", error);
      return count || 0;
    },

    async countAllNonCancelled(): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("registrations")
        .select("id", { count: "exact", head: true })
        .neq("status", "cancelled");
      if (error) throwMappedSupabaseError("registrations.countAllNonCancelled", error);
      return count || 0;
    },

    async getLiveCounts() {
      const client = getClient();
      let { data, error } = await client
        .from("registrations")
        .select("team_id, status, review_status")
        .neq("status", "cancelled");

      if (
        error &&
        (error.code === "42703" ||
          error.code === "PGRST204" ||
          /review_status/.test(error.message || ""))
      ) {
        const retry = await client
          .from("registrations")
          .select("team_id, status")
          .neq("status", "cancelled");
        data = retry.data as typeof data;
        error = retry.error;
      }

      if (error) throwMappedSupabaseError("registrations.getLiveCounts", error);
      const activeRows = ((data || []) as Array<{ team_id: string; review_status?: string }>).filter(
        (r) => r.review_status !== "declined"
      );
      const activeTeamIds = Array.from(new Set(activeRows.map((r) => r.team_id)));

      let activeParticipants = 0;
      if (activeTeamIds.length > 0) {
        const { count, error: pErr } = await client
          .from("participants")
          .select("id", { count: "exact", head: true })
          .in("team_id", activeTeamIds);
        if (pErr) throwMappedSupabaseError("registrations.getLiveCounts.participants", pErr);
        activeParticipants = count || 0;
      }

      return {
        activeRegistrations: activeRows.length,
        activeTeams: activeTeamIds.length,
        activeParticipants,
      };
    },

    async findPaymentInfoByCode(code: string): Promise<RegistrationPaymentInfoRow | null> {
      const client = getClient();
      const { data, error } = await client
        .from("registrations")
        .select(
          "id, registration_code, event_id, team_id, status, amount_due, payment_required, is_sample, created_at, teams(name, team_code, events(title, slug, registration_fee_label))"
        )
        .eq("registration_code", code.trim().toUpperCase())
        .maybeSingle();

      if (error) throwMappedSupabaseError("registrations.findPaymentInfoByCode", error);
      if (!data) return null;
      const r = data as unknown as JoinedRegistration & { team_id?: string };
      let memberCount = 0;
      if (r.team_id) {
        const { count, error: pErr } = await client
          .from("participants")
          .select("id", { count: "exact", head: true })
          .eq("team_id", r.team_id);
        if (pErr) throwMappedSupabaseError("registrations.findPaymentInfoByCode.members", pErr);
        memberCount = count || 0;
      }
      return {
        id: r.id,
        registration_code: r.registration_code,
        event_id: r.event_id,
        team_id: r.team_id,
        member_count: memberCount,
        status: r.status,
        amount_due: Number(r.amount_due),
        payment_required: r.payment_required ? 1 : 0,
        is_sample: r.is_sample ? 1 : 0,
        created_at: r.created_at,
        event_title: r.teams?.events?.title || "",
        event_slug: r.teams?.events?.slug || "",
        registration_fee_label: r.teams?.events?.registration_fee_label || "",
        team_name: r.teams?.name || "",
        team_code: r.teams?.team_code || "",
      };
    },

    async findByCodeAndLeaderEmail(
      code: string,
      leaderEmail: string
    ): Promise<RegistrationLeaderMatch | null> {
      const client = getClient();
      const { data, error } = await client
        .from("registrations")
        .select("id, registration_code, event_id, team_id, status, amount_due, payment_required")
        .eq("registration_code", code.trim().toUpperCase())
        .maybeSingle();

      if (error) throwMappedSupabaseError("registrations.findByCode", error);
      if (!data) return null;
      const r = data as {
        id: string;
        registration_code: string;
        event_id: string;
        team_id: string;
        status: RegistrationStatus;
        amount_due: number | string;
        payment_required: boolean;
      };

      const { data: leader, error: leaderErr } = await client
        .from("participants")
        .select("id")
        .eq("team_id", r.team_id)
        .eq("role", "leader")
        .ilike("email", leaderEmail.trim().toLowerCase())
        .maybeSingle();

      if (leaderErr) throwMappedSupabaseError("registrations.verifyLeader", leaderErr);
      if (!leader) return null;

      return {
        id: r.id,
        registration_code: r.registration_code,
        event_id: r.event_id,
        team_id: r.team_id,
        status: r.status,
        amount_due: Number(r.amount_due),
        payment_required: r.payment_required ? 1 : 0,
      };
    },

    async findStatusLookup(
      code: string,
      leaderEmail: string
    ): Promise<RegistrationStatusLookupRow | null> {
      const client = getClient();
      const build = (withReview: boolean) =>
        client
          .from("registrations")
          .select(
            withReview
              ? "id, registration_code, status, review_status, review_reason, review_decided_at, amount_due, payment_required, is_sample, created_at, updated_at, team_id, teams(team_code, name, institution, track, events(title, slug, date_label, venue))"
              : "id, registration_code, status, amount_due, payment_required, is_sample, created_at, updated_at, team_id, teams(team_code, name, institution, track, events(title, slug, date_label, venue))"
          )
          .eq("registration_code", code.trim().toUpperCase())
          .maybeSingle();

      let { data, error } = await build(true);
      if (
        error &&
        (error.code === "42703" ||
          error.code === "PGRST204" ||
          /review_status|review_reason|review_decided/.test(error.message || ""))
      ) {
        const retry = await build(false);
        data = retry.data;
        error = retry.error;
      }

      if (error) throwMappedSupabaseError("registrations.findStatusLookup", error);
      if (!data) return null;
      const r = data as unknown as JoinedRegistration;

      const { data: leader, error: leaderErr } = await client
        .from("participants")
        .select("id")
        .eq("team_id", r.team_id)
        .eq("role", "leader")
        .ilike("email", leaderEmail.trim().toLowerCase())
        .maybeSingle();

      if (leaderErr) throwMappedSupabaseError("registrations.verifyStatusLeader", leaderErr);
      if (!leader) return null;

      return {
        id: r.id,
        registration_code: r.registration_code,
        status: r.status,
        review_status: r.review_status || "pending",
        review_reason: r.review_reason || "",
        review_decided_at: r.review_decided_at ?? null,
        amount_due: Number(r.amount_due),
        payment_required: r.payment_required ? 1 : 0,
        is_sample: r.is_sample ? 1 : 0,
        created_at: r.created_at,
        updated_at: r.updated_at,
        event_title: r.teams?.events?.title || "",
        event_slug: r.teams?.events?.slug || "",
        date_label: r.teams?.events?.date_label || "",
        venue: r.teams?.events?.venue || "",
        team_id: r.team_id,
        team_code: r.teams?.team_code || "",
        team_name: r.teams?.name || "",
        institution: r.teams?.institution || "",
        track: r.teams?.track || "",
      };
    },

    async listAdmin(filters: AdminRegistrationFilters): Promise<AdminRegistrationRow[]> {
      const client = getClient();
      const buildQuery = (includeReviewCols: boolean) => {
        const cols = includeReviewCols
          ? "id, registration_code, event_id, team_id, status, review_status, review_reason, review_decided_by, review_decided_at, amount_due, payment_required, notes, is_sample, created_at, updated_at, reviewed_at, teams(team_code, name, institution, track, events(title, slug, date_label, venue, registration_fee_label))"
          : "id, registration_code, event_id, team_id, status, amount_due, payment_required, notes, is_sample, created_at, updated_at, reviewed_at, teams(team_code, name, institution, track, events(title, slug, date_label, venue, registration_fee_label))";
        let q = client
          .from("registrations")
          .select(cols)
          .order("created_at", { ascending: false });

        if (filters.eventId !== undefined) {
          q = q.eq("event_id", String(filters.eventId));
        }
        if (filters.status && filters.status !== "all") {
          q = q.eq("status", filters.status);
        }
        if (includeReviewCols && filters.reviewStatus && filters.reviewStatus !== "all") {
          q = q.eq("review_status", filters.reviewStatus);
        }
        if (filters.sample === "only") {
          q = q.eq("is_sample", true);
        } else if (filters.sample === "exclude") {
          q = q.eq("is_sample", false);
        }
        if (filters.limit && filters.limit > 0) {
          const start = Math.max(0, Math.floor(filters.offset || 0));
          const end = start + Math.min(500, Math.floor(filters.limit)) - 1;
          q = q.range(start, end);
        }
        return q;
      };

      let reviewSchemaReady = true;
      let { data, error } = await buildQuery(true);
      if (
        error &&
        (error.code === "42703" ||
          error.code === "PGRST204" ||
          /review_status|review_reason|review_decided/.test(error.message || ""))
      ) {
        reviewSchemaReady = false;
        const retry = await buildQuery(false);
        data = retry.data;
        error = retry.error;
      }

      if (error) throwMappedSupabaseError("registrations.listAdmin", error);
      const regs = (data || []) as unknown as JoinedRegistration[];
      if (regs.length === 0) return [];

      const teamIds = regs.map((r) => r.team_id);
      const regIds = regs.map((r) => r.id);
      const reviewerIds = reviewSchemaReady
        ? Array.from(
            new Set(
              regs
                .map((r) => r.review_decided_by)
                .filter((v): v is string => Boolean(v))
            )
          )
        : [];

      const [
        { data: membersData, error: mErr },
        { data: payData, error: pErr },
        reviewerRes,
      ] = await Promise.all([
        client
          .from("participants")
          .select("id, team_id, full_name, email, phone, institution, department, year_of_study, role")
          .in("team_id", teamIds)
          .order("role", { ascending: false })
          .order("created_at", { ascending: true }),
        client
          .from("payment_submissions")
          .select("registration_id, verification_status, created_at")
          .in("registration_id", regIds)
          .order("created_at", { ascending: false }),
        reviewerIds.length > 0
          ? client.from("admin_profiles").select("id, full_name").in("id", reviewerIds)
          : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }>, error: null }),
      ]);

      if (mErr) throwMappedSupabaseError("registrations.listMembers", mErr);
      if (pErr) throwMappedSupabaseError("registrations.listPayments", pErr);

      const reviewerNames = new Map<string, string>();
      for (const rv of (reviewerRes.data || []) as Array<{ id: string; full_name: string }>) {
        reviewerNames.set(rv.id, rv.full_name);
      }

      const membersByTeam = new Map<string, AdminRegistrationRow["members"]>();
      for (const m of (membersData || []) as Array<
        AdminRegistrationRow["members"][number] & { team_id: string }
      >) {
        const arr = membersByTeam.get(m.team_id) || [];
        arr.push({
          id: m.id,
          full_name: m.full_name,
          email: m.email,
          phone: m.phone,
          institution: m.institution,
          department: m.department,
          year_of_study: m.year_of_study,
          role: m.role,
        });
        membersByTeam.set(m.team_id, arr);
      }

      const latestPayByReg = new Map<string, string>();
      for (const p of (payData || []) as Array<{
        registration_id: string;
        verification_status: string;
      }>) {
        if (!latestPayByReg.has(p.registration_id)) {
          latestPayByReg.set(p.registration_id, p.verification_status);
        }
      }

      let rows: AdminRegistrationRow[] = regs.map((r) => {
        const members = membersByTeam.get(r.team_id) || [];
        const leader = members.find((m) => m.role === "leader") || members[0];
        return {
          id: r.id,
          registration_code: r.registration_code,
          event_id: r.event_id,
          team_id: r.team_id,
          status: r.status,
          review_status: r.review_status || "pending",
          review_reason: r.review_reason || "",
          review_decided_by: r.review_decided_by ?? null,
          review_decided_by_name: r.review_decided_by
            ? reviewerNames.get(r.review_decided_by) ?? null
            : null,
          review_decided_at: r.review_decided_at ?? null,
          review_schema_ready: reviewSchemaReady,
          amount_due: Number(r.amount_due),
          payment_required: r.payment_required ? 1 : 0,
          notes: r.notes || "",
          is_sample: r.is_sample ? 1 : 0,
          created_at: r.created_at,
          updated_at: r.updated_at,
          reviewed_at: r.reviewed_at,
          event_title: r.teams?.events?.title || "",
          team_code: r.teams?.team_code || "",
          team_name: r.teams?.name || "",
          institution: r.teams?.institution || "",
          track: r.teams?.track || "",
          member_count: members.length,
          leader_email: leader?.email ?? null,
          leader_name: leader?.full_name ?? null,
          leader_phone: leader?.phone ?? null,
          latest_payment_status: latestPayByReg.get(r.id) ?? null,
          members,
        };
      });

      if (!reviewSchemaReady && filters.reviewStatus && filters.reviewStatus !== "all") {
        rows = rows.filter((row) => row.review_status === filters.reviewStatus);
      }

      if (filters.search) {
        const q = filters.search.toLowerCase();
        rows = rows.filter(
          (row) =>
            row.registration_code.toLowerCase().includes(q) ||
            row.team_name.toLowerCase().includes(q) ||
            row.team_code.toLowerCase().includes(q) ||
            row.institution.toLowerCase().includes(q) ||
            row.members.some(
              (m) =>
                m.email.toLowerCase().includes(q) ||
                m.full_name.toLowerCase().includes(q) ||
                m.phone.toLowerCase().includes(q)
            )
        );
      }

      return rows;
    },

    async listRecentSummary(limit = 6): Promise<Array<Record<string, unknown>>> {
      const client = getClient();
      const { data, error } = await client
        .from("registrations")
        .select("id, registration_code, status, amount_due, is_sample, created_at, teams(name, events(title))")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) throwMappedSupabaseError("registrations.listRecentSummary", error);
      return ((data || []) as unknown as JoinedRegistration[]).map((r) => ({
        id: r.id,
        registration_code: r.registration_code,
        status: r.status,
        amount_due: Number(r.amount_due),
        is_sample: r.is_sample ? 1 : 0,
        created_at: r.created_at,
        event_title: r.teams?.events?.title || "",
        team_name: r.teams?.name || "",
      }));
    },

    async listForCsvExport(): Promise<RegistrationExportRow[]> {
      const rows = await this.listAdmin({ sample: "all" });
      return rows.map((r) => ({
        registration_code: r.registration_code,
        event_title: r.event_title,
        team_code: r.team_code,
        team_name: r.team_name,
        institution: r.institution,
        track: r.track,
        status: r.status,
        amount_due: r.amount_due,
        is_sample: r.is_sample,
        leader_name: r.leader_name,
        leader_email: r.leader_email,
        leader_phone: r.leader_phone,
        member_count: r.member_count,
        created_at: r.created_at,
      }));
    },

    async registerTeamAtomic(
      input: RegisterTeamAtomicInput
    ): Promise<RegisterTeamAtomicResult> {
      const client = getClient();
      const { data, error } = await client.rpc("register_team_atomic", {
        p_event_id: String(input.event_id),
        p_team_code: input.team_code,
        p_team_name: input.team_name,
        p_institution: input.institution,
        p_track: input.track,
        p_registration_code: input.registration_code,
        p_members: input.members,
        p_is_sample: false,
      });

      if (error) throwMappedSupabaseError("registrations.registerTeamAtomic", error);
      const res = data as RegisterTeamAtomicResult;
      return {
        team_id: res.team_id,
        registration_id: res.registration_id,
        registration_code: res.registration_code,
        team_code: res.team_code,
        status: res.status,
        payment_required: Boolean(res.payment_required),
        amount_due: Number(res.amount_due),
        leader_email: res.leader_email,
      };
    },

    async updateStatus(
      id: EntityId,
      status: RegistrationStatus,
      notes: string,
      reviewedBy: EntityId
    ): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("registrations")
        .update({
          status,
          notes,
          reviewed_by: String(reviewedBy),
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", String(id))
        .select("id");

      if (error) throwMappedSupabaseError("registrations.updateStatus", error);
      return Boolean(data && data.length > 0);
    },

    async decideReview(input: {
      id: EntityId;
      decision: "approved" | "declined";
      reason: string;
      decidedBy: EntityId;
    }): Promise<{ ok: true } | { ok: false; code: "NOT_FOUND" | "ALREADY_DECIDED" | "SCHEMA_MISSING" }> {
      const client = getClient();
      const { data: existing, error: readErr } = await client
        .from("registrations")
        .select("id, review_status")
        .eq("id", String(input.id))
        .maybeSingle();

      if (readErr) {
        if (
          readErr.code === "42703" ||
          readErr.code === "PGRST204" ||
          /review_status|review_reason|review_decided/.test(readErr.message || "")
        ) {
          return { ok: false, code: "SCHEMA_MISSING" };
        }
        throwMappedSupabaseError("registrations.decideReview.read", readErr);
      }
      if (!existing) return { ok: false, code: "NOT_FOUND" };
      if ((existing as { review_status: string }).review_status !== "pending") {
        return { ok: false, code: "ALREADY_DECIDED" };
      }

      // Conditional update prevents concurrent duplicate decisions and NEVER touches payment status
      const { data: updated, error: updErr } = await client
        .from("registrations")
        .update({
          review_status: input.decision,
          review_reason: input.reason,
          review_decided_by: String(input.decidedBy),
          review_decided_at: new Date().toISOString(),
        })
        .eq("id", String(input.id))
        .eq("review_status", "pending")
        .select("id");

      if (updErr) {
        if (updErr.code === "42703" || updErr.code === "PGRST204") {
          return { ok: false, code: "SCHEMA_MISSING" };
        }
        throwMappedSupabaseError("registrations.decideReview.update", updErr);
      }
      if (!updated || updated.length === 0) {
        return { ok: false, code: "ALREADY_DECIDED" };
      }
      return { ok: true };
    },

    async deleteCascadeById(id: EntityId) {
      const client = getClient();
      const { data: existing, error: readErr } = await client
        .from("registrations")
        .select("id, team_id, registration_code, teams(name)")
        .eq("id", String(id))
        .maybeSingle();

      if (readErr) throwMappedSupabaseError("registrations.deleteCascade.read", readErr);
      if (!existing) return { deleted: false, screenshot_paths: [] };

      const row = existing as unknown as {
        id: string;
        team_id: string;
        registration_code: string;
        teams: { name: string } | null;
      };

      const { data: shots } = await client
        .from("payment_submissions")
        .select("screenshot_path")
        .eq("registration_id", row.id);
      const screenshotPaths = ((shots || []) as Array<{ screenshot_path: string }>)
        .map((s) => s.screenshot_path)
        .filter((p) => Boolean(p && p.trim()));

      // Deleting the parent team cascades participants, registrations, and payment_submissions
      const { error: delErr } = await client.from("teams").delete().eq("id", row.team_id);
      if (delErr) throwMappedSupabaseError("registrations.deleteCascade.team", delErr);

      return {
        deleted: true,
        registration_code: row.registration_code,
        team_name: row.teams?.name || "",
        screenshot_paths: screenshotPaths,
      };
    },
  };
}
