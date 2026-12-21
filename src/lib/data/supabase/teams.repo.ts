import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntityId, TeamRecord } from "../../types";
import type { TeamsRepository, TeamWriteInput } from "../contracts";
import type { SupabaseTeamRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

function mapTeam(row: SupabaseTeamRow): TeamRecord {
  return {
    id: row.id,
    event_id: row.event_id,
    team_code: row.team_code,
    name: row.name,
    institution: row.institution,
    track: row.track,
    is_sample: row.is_sample ? 1 : 0,
    created_at: row.created_at,
  };
}

export function createSupabaseTeamsRepository(
  getClient: () => SupabaseClient
): TeamsRepository {
  return {
    async findById(id: EntityId): Promise<TeamRecord | null> {
      const client = getClient();
      const { data, error } = await client
        .from("teams")
        .select("*")
        .eq("id", String(id))
        .maybeSingle();
      if (error) throwMappedSupabaseError("teams.findById", error);
      return data ? mapTeam(data as SupabaseTeamRow) : null;
    },

    async listByEvent(eventId: EntityId): Promise<TeamRecord[]> {
      const client = getClient();
      const { data, error } = await client
        .from("teams")
        .select("*")
        .eq("event_id", String(eventId))
        .order("created_at", { ascending: false });
      if (error) throwMappedSupabaseError("teams.listByEvent", error);
      return ((data || []) as SupabaseTeamRow[]).map(mapTeam);
    },

    async create(input: TeamWriteInput): Promise<string> {
      const client = getClient();
      const { data, error } = await client
        .from("teams")
        .insert({
          event_id: String(input.event_id),
          team_code: input.team_code,
          name: input.name,
          institution: input.institution,
          track: input.track,
          is_sample: Boolean(input.is_sample),
        })
        .select("id")
        .single();
      if (error) throwMappedSupabaseError("teams.create", error);
      return (data as { id: string }).id;
    },

    async countAll(): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("teams")
        .select("id", { count: "exact", head: true });
      if (error) throwMappedSupabaseError("teams.countAll", error);
      return count || 0;
    },
  };
}
