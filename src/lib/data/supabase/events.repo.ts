import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntityId, EventRecord, ParsedEvent } from "../../types";
import type { EventsRepository, EventWriteInput } from "../contracts";
import type { SupabaseEventRow } from "../../supabase/types";
import {
  countNonCancelledByEventMap,
  mapSupabaseEventRow,
  mapSupabaseEventToRawRecord,
  throwMappedSupabaseError,
} from "./helpers";

export function createSupabaseEventsRepository(
  getClient: () => SupabaseClient
): EventsRepository {
  return {
    async listPublished(): Promise<ParsedEvent[]> {
      const client = getClient();
      const { data, error } = await client
        .from("events")
        .select("*")
        .in("status", ["published", "closed"])
        .order("is_featured", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) throwMappedSupabaseError("events.listPublished", error);
      const rows = (data || []) as SupabaseEventRow[];
      const countMap = await countNonCancelledByEventMap(
        client,
        rows.map((r) => r.id)
      );
      return rows.map((row) => mapSupabaseEventRow(row, countMap.get(row.id) || 0));
    },

    async listAllAdmin(): Promise<ParsedEvent[]> {
      const client = getClient();
      const { data, error } = await client
        .from("events")
        .select("*")
        .order("is_featured", { ascending: false })
        .order("updated_at", { ascending: false });

      if (error) throwMappedSupabaseError("events.listAllAdmin", error);
      const rows = (data || []) as SupabaseEventRow[];
      const countMap = await countNonCancelledByEventMap(
        client,
        rows.map((r) => r.id)
      );
      return rows.map((row) => mapSupabaseEventRow(row, countMap.get(row.id) || 0));
    },

    async listRaw(): Promise<EventRecord[]> {
      const client = getClient();
      const { data, error } = await client.from("events").select("*");
      if (error) throwMappedSupabaseError("events.listRaw", error);
      return ((data || []) as SupabaseEventRow[]).map(mapSupabaseEventToRawRecord);
    },

    async findBySlug(
      slug: string,
      includeUnpublished = false
    ): Promise<ParsedEvent | null> {
      const client = getClient();
      let query = client.from("events").select("*").eq("slug", slug);
      if (!includeUnpublished) {
        query = query.in("status", ["published", "closed"]);
      }
      const { data, error } = await query.maybeSingle();
      if (error) throwMappedSupabaseError("events.findBySlug", error);
      if (!data) return null;
      const row = data as SupabaseEventRow;
      const countMap = await countNonCancelledByEventMap(client, [row.id]);
      return mapSupabaseEventRow(row, countMap.get(row.id) || 0);
    },

    async findById(id: EntityId): Promise<ParsedEvent | null> {
      const client = getClient();
      const { data, error } = await client
        .from("events")
        .select("*")
        .eq("id", String(id))
        .maybeSingle();
      if (error) throwMappedSupabaseError("events.findById", error);
      if (!data) return null;
      const row = data as SupabaseEventRow;
      const countMap = await countNonCancelledByEventMap(client, [row.id]);
      return mapSupabaseEventRow(row, countMap.get(row.id) || 0);
    },

    async existsBySlug(slug: string, excludeId?: EntityId): Promise<boolean> {
      const client = getClient();
      let query = client.from("events").select("id").eq("slug", slug);
      if (excludeId !== undefined) {
        query = query.neq("id", String(excludeId));
      }
      const { data, error } = await query.maybeSingle();
      if (error) throwMappedSupabaseError("events.existsBySlug", error);
      return Boolean(data);
    },

    async existsById(id: EntityId): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("events")
        .select("id")
        .eq("id", String(id))
        .maybeSingle();
      if (error) throwMappedSupabaseError("events.existsById", error);
      return Boolean(data);
    },

    async create(d: EventWriteInput): Promise<string> {
      const client = getClient();
      const { data, error } = await client
        .from("events")
        .insert({
          slug: d.slug,
          title: d.title,
          tagline: d.tagline,
          description: d.description,
          category: d.category,
          status: d.status,
          date_label: d.date_label,
          start_at: d.start_at || null,
          end_at: d.end_at || null,
          venue: d.venue,
          mode: d.mode,
          team_size_min: d.team_size_min,
          team_size_max: d.team_size_max,
          team_size_label: d.team_size_label,
          registration_fee: d.registration_fee,
          registration_fee_label: d.registration_fee_label,
          max_teams: d.max_teams,
          registration_open: d.registration_open,
          rules: d.rules,
          schedule: d.schedule,
          prizes: d.prizes,
          sponsors: d.sponsors,
          tracks: d.tracks,
          faqs: d.faqs,
          is_featured: d.is_featured,
          is_sample: false,
        })
        .select("id")
        .single();

      if (error) throwMappedSupabaseError("events.create", error);
      return (data as { id: string }).id;
    },

    async update(id: EntityId, d: EventWriteInput): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("events")
        .update({
          slug: d.slug,
          title: d.title,
          tagline: d.tagline,
          description: d.description,
          category: d.category,
          status: d.status,
          date_label: d.date_label,
          start_at: d.start_at || null,
          end_at: d.end_at || null,
          venue: d.venue,
          mode: d.mode,
          team_size_min: d.team_size_min,
          team_size_max: d.team_size_max,
          team_size_label: d.team_size_label,
          registration_fee: d.registration_fee,
          registration_fee_label: d.registration_fee_label,
          max_teams: d.max_teams,
          registration_open: d.registration_open,
          rules: d.rules,
          schedule: d.schedule,
          prizes: d.prizes,
          sponsors: d.sponsors,
          tracks: d.tracks,
          faqs: d.faqs,
          is_featured: d.is_featured,
        })
        .eq("id", String(id))
        .select("id");

      if (error) throwMappedSupabaseError("events.update", error);
      return Boolean(data && data.length > 0);
    },

    async delete(id: EntityId): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("events")
        .delete()
        .eq("id", String(id))
        .select("id");

      if (error) throwMappedSupabaseError("events.delete", error);
      return Boolean(data && data.length > 0);
    },

    async countAll(): Promise<number> {
      const client = getClient();
      const { count, error } = await client
        .from("events")
        .select("id", { count: "exact", head: true });
      if (error) throwMappedSupabaseError("events.countAll", error);
      return count || 0;
    },
  };
}
