import type { SupabaseClient } from "@supabase/supabase-js";
import { settingsToMap } from "../../template";
import type { SiteSetting } from "../../types";
import type { SiteSettingsRepository } from "../contracts";
import type { SupabaseSiteSettingRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

export function createSupabaseSiteSettingsRepository(
  getClient: () => SupabaseClient
): SiteSettingsRepository {
  return {
    async listAll(): Promise<SiteSetting[]> {
      const client = getClient();
      const { data, error } = await client
        .from("site_settings")
        .select("*")
        .order("category", { ascending: true })
        .order("key", { ascending: true });

      if (error) throwMappedSupabaseError("siteSettings.listAll", error);
      return (data || []) as SupabaseSiteSettingRow[];
    },

    async getMap(): Promise<Record<string, string>> {
      const all = await this.listAll();
      return settingsToMap(all);
    },

    async updateMany(entries: Array<[string, string]>): Promise<string[]> {
      const client = getClient();
      const updatedKeys: string[] = [];

      for (const [key, value] of entries) {
        const { data, error } = await client
          .from("site_settings")
          .update({ value })
          .eq("key", key)
          .select("key");

        if (error) throwMappedSupabaseError("siteSettings.updateMany", error);
        if (data && data.length > 0) updatedKeys.push(key);
      }

      return updatedKeys;
    },
  };
}
