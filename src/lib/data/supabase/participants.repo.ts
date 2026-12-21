import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntityId, ParticipantRecord } from "../../types";
import type { ParticipantsRepository, ParticipantWriteInput } from "../contracts";
import type { SupabaseParticipantRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

function mapParticipant(row: SupabaseParticipantRow): ParticipantRecord {
  return {
    id: row.id,
    team_id: row.team_id,
    event_id: row.event_id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    institution: row.institution,
    department: row.department,
    year_of_study: row.year_of_study,
    role: row.role,
    is_sample: row.is_sample ? 1 : 0,
    created_at: row.created_at,
  };
}

export function createSupabaseParticipantsRepository(
  getClient: () => SupabaseClient
): ParticipantsRepository {
  return {
    async listByTeam(teamId: EntityId): Promise<ParticipantRecord[]> {
      const client = getClient();
      const { data, error } = await client
        .from("participants")
        .select("*")
        .eq("team_id", String(teamId))
        .order("role", { ascending: false })
        .order("created_at", { ascending: true });
      if (error) throwMappedSupabaseError("participants.listByTeam", error);
      return ((data || []) as SupabaseParticipantRow[]).map(mapParticipant);
    },

    async listPublicRosterByTeam(teamId: EntityId) {
      const client = getClient();
      const { data, error } = await client
        .from("participants")
        .select("full_name, role, institution, department, year_of_study")
        .eq("team_id", String(teamId))
        .order("role", { ascending: false })
        .order("created_at", { ascending: true });
      if (error) throwMappedSupabaseError("participants.listPublicRosterByTeam", error);
      return (data || []) as Array<{
        full_name: string;
        role: "leader" | "member";
        institution: string;
        department: string;
        year_of_study: string;
      }>;
    },

    async findActiveByEventAndEmail(
      eventId: EntityId,
      email: string
    ): Promise<{ id: EntityId } | null> {
      const client = getClient();
      const { data, error } = await client
        .from("participants")
        .select("id, team_id")
        .eq("event_id", String(eventId))
        .ilike("email", email.trim().toLowerCase());

      if (error) throwMappedSupabaseError("participants.findActiveByEventAndEmail", error);
      const matches = (data || []) as Array<{ id: string; team_id: string }>;
      if (matches.length === 0) return null;

      const { data: activeRegs, error: regErr } = await client
        .from("registrations")
        .select("team_id")
        .in(
          "team_id",
          matches.map((m) => m.team_id)
        )
        .neq("status", "cancelled");
      if (regErr) throwMappedSupabaseError("participants.findActiveRegs", regErr);

      const activeTeams = new Set(
        ((activeRegs || []) as Array<{ team_id: string }>).map((r) => r.team_id)
      );
      const hit = matches.find((m) => activeTeams.has(m.team_id));
      return hit ? { id: hit.id } : null;
    },

    async create(input: ParticipantWriteInput): Promise<string> {
      const client = getClient();
      const { data, error } = await client
        .from("participants")
        .insert({
          team_id: String(input.team_id),
          event_id: String(input.event_id),
          full_name: input.full_name,
          email: input.email.toLowerCase(),
          phone: input.phone,
          institution: input.institution,
          department: input.department,
          year_of_study: input.year_of_study,
          role: input.role,
          is_sample: Boolean(input.is_sample),
        })
        .select("id")
        .single();
      if (error) throwMappedSupabaseError("participants.create", error);
      return (data as { id: string }).id;
    },

    async countAll(): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("participants")
        .select("id", { count: "exact", head: true });
      if (error) throwMappedSupabaseError("participants.countAll", error);
      return count || 0;
    },
  };
}
