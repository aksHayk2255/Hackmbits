import type { DataLayer } from "./contracts";
import { env } from "../env";
import { sqliteDataLayer } from "./sqlite";
import { getSupabaseDataLayer } from "./supabase";

/**
 * Centralized server-side Data Layer Provider.
 *
 * Explicitly switches between `sqlite` (default) and `supabase` based on
 * `DATABASE_PROVIDER`. Never silently falls back when Supabase fails or
 * credentials are missing — fails fast with an explicit error.
 */
export function getDataLayer(): DataLayer {
  const provider = env.databaseProvider;
  if (provider === "supabase") {
    return getSupabaseDataLayer();
  }
  return sqliteDataLayer;
}

export * from "./contracts";
export { parseEventRecord, parseOcrFlags } from "./mappers";
export { createSupabaseDataLayer } from "./supabase";
