import type { SupabaseClient } from "@supabase/supabase-js";
import type { AnnouncementRecord, EntityId } from "../../types";
import type { AnnouncementsRepository, AnnouncementWriteInput } from "../contracts";
import type { SupabaseAnnouncementRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

function mapAnnouncement(row: SupabaseAnnouncementRow): AnnouncementRecord {
  return {
    id: row.id,
    event_id: row.event_id,
    title: row.title,
    body: row.body,
    priority: row.priority,
    published: row.published ? 1 : 0,
    pinned: row.pinned ? 1 : 0,
    is_sample: row.is_sample ? 1 : 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
    event_title: row.events?.title ?? null,
  };
}

export function createSupabaseAnnouncementsRepository(
  getClient: () => SupabaseClient
): AnnouncementsRepository {
  return {
    async listPublished(limit = 20): Promise<AnnouncementRecord[]> {
      const client = getClient();
      const { data, error } = await client
        .from("announcements")
        .select("*, events(title)")
        .eq("published", true)
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) throwMappedSupabaseError("announcements.listPublished", error);
      return ((data || []) as SupabaseAnnouncementRow[]).map(mapAnnouncement);
    },

    async listAllAdmin(): Promise<AnnouncementRecord[]> {
      const client = getClient();
      const { data, error } = await client
        .from("announcements")
        .select("*, events(title)")
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) throwMappedSupabaseError("announcements.listAllAdmin", error);
      return ((data || []) as SupabaseAnnouncementRow[]).map(mapAnnouncement);
    },

    async findById(id: EntityId): Promise<AnnouncementRecord | null> {
      const client = getClient();
      const { data, error } = await client
        .from("announcements")
        .select("*, events(title)")
        .eq("id", String(id))
        .maybeSingle();

      if (error) throwMappedSupabaseError("announcements.findById", error);
      return data ? mapAnnouncement(data as SupabaseAnnouncementRow) : null;
    },

    async create(input: AnnouncementWriteInput): Promise<AnnouncementRecord> {
      const client = getClient();
      const { data, error } = await client
        .from("announcements")
        .insert({
          event_id: input.event_id ? String(input.event_id) : null,
          title: input.title,
          body: input.body,
          priority: input.priority,
          published: input.published,
          pinned: input.pinned,
          is_sample: false,
        })
        .select("*, events(title)")
        .single();

      if (error) throwMappedSupabaseError("announcements.create", error);
      return mapAnnouncement(data as SupabaseAnnouncementRow);
    },

    async update(
      id: EntityId,
      input: AnnouncementWriteInput
    ): Promise<AnnouncementRecord | null> {
      const client = getClient();
      const { data, error } = await client
        .from("announcements")
        .update({
          event_id: input.event_id ? String(input.event_id) : null,
          title: input.title,
          body: input.body,
          priority: input.priority,
          published: input.published,
          pinned: input.pinned,
        })
        .eq("id", String(id))
        .select("*, events(title)")
        .maybeSingle();

      if (error) throwMappedSupabaseError("announcements.update", error);
      return data ? mapAnnouncement(data as SupabaseAnnouncementRow) : null;
    },

    async delete(id: EntityId): Promise<boolean> {
      const client = getClient();
      const { data, error } = await client
        .from("announcements")
        .delete()
        .eq("id", String(id))
        .select("id");

      if (error) throwMappedSupabaseError("announcements.delete", error);
      return Boolean(data && data.length > 0);
    },
  };
}
