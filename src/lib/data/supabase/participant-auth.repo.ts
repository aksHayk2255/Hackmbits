import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntityId } from "../../types";
import type {
  CreateParticipantAccountInput,
  ParticipantAccount,
  ParticipantAccountWithHash,
  ParticipantAuthRepository,
} from "../contracts";
import { throwMappedSupabaseError } from "./helpers";

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    /participant_accounts|participant_sessions/.test(error.message || "")
  );
}

function schemaMissingError(): Error {
  const err = new Error("PARTICIPANT_SCHEMA_MISSING");
  (err as Error & { code?: string }).code = "PARTICIPANT_SCHEMA_MISSING";
  return err;
}

function mapAccount(row: Record<string, unknown>): ParticipantAccount {
  return {
    id: row.id as string,
    full_name: String(row.full_name || ""),
    email: String(row.email || ""),
    phone: String(row.phone || ""),
    college: String(row.college || ""),
    active: Boolean(row.active),
    last_login_at: (row.last_login_at as string | null) ?? null,
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || ""),
  };
}

export function createSupabaseParticipantAuthRepository(
  getClient: () => SupabaseClient
): ParticipantAuthRepository {
  return {
    async findByEmailWithHash(email: string): Promise<ParticipantAccountWithHash | null> {
      const client = getClient();
      const { data, error } = await client
        .from("participant_accounts")
        .select("*")
        .ilike("email", email.trim().toLowerCase())
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) throw schemaMissingError();
        throwMappedSupabaseError("participantAuth.findByEmailWithHash", error);
      }
      if (!data) return null;
      const row = data as Record<string, unknown>;
      return { ...mapAccount(row), password_hash: String(row.password_hash || "") };
    },

    async findById(id: EntityId): Promise<ParticipantAccount | null> {
      const client = getClient();
      const { data, error } = await client
        .from("participant_accounts")
        .select("id, full_name, email, phone, college, active, last_login_at, created_at, updated_at")
        .eq("id", String(id))
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) throw schemaMissingError();
        throwMappedSupabaseError("participantAuth.findById", error);
      }
      return data ? mapAccount(data as Record<string, unknown>) : null;
    },

    async existsByEmail(email: string): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("participant_accounts")
        .select("id")
        .ilike("email", email.trim().toLowerCase())
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) throw schemaMissingError();
        throwMappedSupabaseError("participantAuth.existsByEmail", error);
      }
      return Boolean(data);
    },

    async create(input: CreateParticipantAccountInput): Promise<string> {
      const client = getClient();
      const { data, error } = await client
        .from("participant_accounts")
        .insert({
          full_name: input.full_name,
          email: input.email.trim().toLowerCase(),
          phone: input.phone,
          college: input.college,
          password_hash: input.password_hash,
          active: true,
        })
        .select("id")
        .single();
      if (error) {
        if (isMissingTableError(error)) throw schemaMissingError();
        throwMappedSupabaseError("participantAuth.create", error);
      }
      return (data as { id: string }).id;
    },

    async updateProfile(id: EntityId, input): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("participant_accounts")
        .update({
          full_name: input.full_name,
          phone: input.phone,
          college: input.college,
        })
        .eq("id", String(id));
      if (error) {
        if (isMissingTableError(error)) throw schemaMissingError();
        throwMappedSupabaseError("participantAuth.updateProfile", error);
      }
    },

    async createSession(params): Promise<void> {
      const client = getClient();
      await client
        .from("participant_sessions")
        .delete()
        .lte("expires_at", new Date().toISOString());
      const { error } = await client.from("participant_sessions").insert({
        token_hash: params.tokenHash,
        participant_id: String(params.participantId),
        expires_at: params.expiresAtIso,
        ip_address: params.ipAddress.slice(0, 64),
        user_agent: params.userAgent.slice(0, 255),
      });
      if (error) {
        if (isMissingTableError(error)) throw schemaMissingError();
        throwMappedSupabaseError("participantAuth.createSession", error);
      }
      await client
        .from("participant_accounts")
        .update({ last_login_at: new Date().toISOString() })
        .eq("id", String(params.participantId));
    },

    async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("participant_sessions")
        .delete()
        .eq("token_hash", tokenHash);
      if (error && !isMissingTableError(error)) {
        throwMappedSupabaseError("participantAuth.deleteSessionByTokenHash", error);
      }
    },

    async findBySessionTokenHash(tokenHash: string): Promise<ParticipantAccount | null> {
      const client = getClient();
      const { data, error } = await client
        .from("participant_sessions")
        .select("expires_at, participant_accounts(id, full_name, email, phone, college, active, last_login_at, created_at, updated_at)")
        .eq("token_hash", tokenHash)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) return null;
        throwMappedSupabaseError("participantAuth.findBySessionTokenHash", error);
      }
      if (!data) return null;
      const acct = (data as unknown as { participant_accounts: Record<string, unknown> | null })
        .participant_accounts;
      if (!acct || !acct.active) return null;
      return mapAccount(acct);
    },

    async findTeamByLeaderAccount(_participantId, leaderEmail) {
      const client = getClient();
      const { data: leaderParts, error: pErr } = await client
        .from("participants")
        .select("team_id")
        .eq("role", "leader")
        .ilike("email", leaderEmail.trim().toLowerCase());
      if (pErr) throwMappedSupabaseError("participantAuth.findTeamLeaderParts", pErr);
      const teamIds = ((leaderParts || []) as Array<{ team_id: string }>).map((p) => p.team_id);
      if (teamIds.length === 0) return null;

      let { data: reg, error: rErr } = await client
        .from("registrations")
        .select(
          "id, registration_code, team_id, event_id, status, review_status, review_reason, amount_due, payment_required"
        )
        .in("team_id", teamIds)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (rErr && (rErr.code === "42703" || /review_status/.test(rErr.message || ""))) {
        const retry = await client
          .from("registrations")
          .select("id, registration_code, team_id, event_id, status, amount_due, payment_required")
          .in("team_id", teamIds)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        reg = retry.data as typeof reg;
        rErr = retry.error;
      }

      if (rErr) throwMappedSupabaseError("participantAuth.findTeamReg", rErr);
      if (!reg) return null;
      const r = reg as Record<string, unknown>;
      return {
        registration_id: r.id as string,
        registration_code: String(r.registration_code),
        team_id: r.team_id as string,
        event_id: r.event_id as string,
        status: String(r.status),
        review_status: ((r.review_status as string) || "pending") as
          | "pending"
          | "approved"
          | "declined",
        review_reason: String(r.review_reason || ""),
        amount_due: Number(r.amount_due || 0),
        payment_required: Number(r.payment_required ? 1 : 0),
      };
    },
  };
}
