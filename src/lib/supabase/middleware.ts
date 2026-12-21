import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC_ADMIN_PATHS = new Set([
  "/admin/login",
  "/admin/setup",
  "/admin/reset-password",
]);

/**
 * Refreshes Supabase Auth session cookies on /admin/* requests when
 * DATABASE_PROVIDER=supabase. Does not replace API-level auth/RBAC checks.
 */
export async function updateSupabaseSession(request: NextRequest) {
  const response = NextResponse.next({ request });

  const provider = (process.env.DATABASE_PROVIDER || "sqlite").trim().toLowerCase();
  if (provider !== "supabase") {
    return response;
  }

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "";

  if (!url || !key) {
    return response;
  }

  let mutableResponse = response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        mutableResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          mutableResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Always use getUser() so tokens are validated by Supabase Auth server.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  if (
    pathname.startsWith("/admin") &&
    !pathname.startsWith("/api/") &&
    !PUBLIC_ADMIN_PATHS.has(pathname) &&
    !user
  ) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/admin/login";
    return NextResponse.redirect(loginUrl);
  }

  return mutableResponse;
}
