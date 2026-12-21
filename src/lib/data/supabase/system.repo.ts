import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ClearedSampleCounts,
  RateLimitCheckResult,
  SampleCountsMap,
  SystemRepository,
} from "../contracts";
import { throwMappedSupabaseError } from "./helpers";

export function createSupabaseSystemRepository(
  getClient: () => SupabaseClient
): SystemRepository {
  return {
    async ping(): Promise<void> {
      const client = getClient();
      const { error } = await client.from("site_settings").select("key").limit(1);
      if (error) throwMappedSupabaseError("system.ping", error);
    },

    async checkRateLimit(
      key: string,
      maxRequests: number,
      windowSeconds: number
    ): Promise<RateLimitCheckResult> {
      const client = getClient();
      const { data, error } = await client.rpc("check_rate_limit_atomic", {
        p_key: key,
        p_max_requests: maxRequests,
        p_window_seconds: windowSeconds,
      });

      if (error) throwMappedSupabaseError("system.checkRateLimit", error);
      const res = data as {
        allowed: boolean;
        remaining: number;
        retry_after_seconds: number;
      };
      return {
        allowed: Boolean(res.allowed),
        remaining: Number(res.remaining || 0),
        retryAfterSeconds: Number(res.retry_after_seconds || 0),
      };
    },

    async getSampleCounts(): Promise<SampleCountsMap> {
      const client = getClient();
      const tables = [
        "events",
        "announcements",
        "teams",
        "participants",
        "registrations",
        "payment_submissions",
      ] as const;

      const counts: SampleCountsMap = {};
      await Promise.all(
        tables.map(async (table) => {
          const [sampleRes, liveRes] = await Promise.all([
            client
              .from(table)
              .select("id", { count: "exact", head: true })
              .eq("is_sample", true),
            client
              .from(table)
              .select("id", { count: "exact", head: true })
              .eq("is_sample", false),
          ]);
          if (sampleRes.error) {
            throwMappedSupabaseError(`system.getSampleCounts(${table}.sample)`, sampleRes.error);
          }
          if (liveRes.error) {
            throwMappedSupabaseError(`system.getSampleCounts(${table}.live)`, liveRes.error);
          }
          counts[table] = {
            sample: sampleRes.count || 0,
            live: liveRes.count || 0,
          };
        })
      );
      return counts;
    },

    async clearSampleData(): Promise<ClearedSampleCounts> {
      const client = getClient();
      const del = async (table: string): Promise<number> => {
        const { data, error } = await client
          .from(table)
          .delete()
          .eq("is_sample", true)
          .select("id");
        if (error) throwMappedSupabaseError(`system.clearSampleData(${table})`, error);
        return data ? data.length : 0;
      };

      const pay = await del("payment_submissions");
      const reg = await del("registrations");
      const part = await del("participants");
      const team = await del("teams");
      const ann = await del("announcements");
      const evt = await del("events");
      return { pay, reg, part, team, ann, evt };
    },
  };
}
