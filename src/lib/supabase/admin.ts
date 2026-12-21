import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminConfig } from "../env";

let adminClientInstance: SupabaseClient | null = null;
let loadedUrl: string | null = null;

/**
 * Server-only privileged Supabase client using the secret / service_role key.
 * Supports both modern `sb_secret_...` and legacy service_role JWT keys.
 *
 * SECURITY:
 *   - NEVER import this module into any Client Component.
 *   - Bypasses RLS — callers MUST independently verify authentication,
 *     authorization, CSRF, rate limits, and input validation.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: getSupabaseAdminClient() cannot run in the browser.");
  }

  const { url, secretKey } = getSupabaseAdminConfig();
  if (adminClientInstance && loadedUrl === url) {
    return adminClientInstance;
  }

  adminClientInstance = createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  loadedUrl = url;
  return adminClientInstance;
}

export function resetSupabaseAdminClientForTests() {
  adminClientInstance = null;
  loadedUrl = null;
}
