import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "../env";

/**
 * Cookie-aware server-side Supabase client for authenticated SSR & API routes.
 * Uses strictly the publishable/anon key so PostgreSQL RLS policies apply.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const { url, key } = getSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component render where cookies are read-only.
          // Middleware handles refreshing auth cookies on navigation requests.
        }
      },
    },
  });
}
