import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDataLayer } from "./data";
import { env } from "./env";
import { generateOpaqueToken, sha256Hex } from "./security";
import { createSupabaseServerClient } from "./supabase/server";
import type { AdminRole, AdminUser, EntityId } from "./types";

export const SESSION_COOKIE_NAME = "eventhub_admin_session";
const SESSION_TTL_HOURS = 12;

export function isSupabaseAuthMode(): boolean {
  return env.databaseProvider === "supabase";
}

export async function countAdminUsers(): Promise<number> {
  return getDataLayer().adminUsers.countAll();
}

export async function createAdminSession(
  userId: EntityId,
  ipAddress: string,
  userAgent: string
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateOpaqueToken(32);
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);

  await getDataLayer().adminUsers.createSession({
    tokenHash,
    userId,
    expiresAtSql: expiresAt.toISOString().replace("T", " ").slice(0, 19),
    ipAddress,
    userAgent,
  });

  return { token, expiresAt };
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!token) return;
  await getDataLayer().adminUsers.deleteSessionByTokenHash(sha256Hex(token));
}

export async function getAdminBySessionToken(
  token: string | undefined
): Promise<AdminUser | null> {
  if (!token) return null;
  return getDataLayer().adminUsers.findAdminByActiveSessionHash(sha256Hex(token));
}

/**
 * Resolves the currently authenticated administrator.
 * - In `supabase` mode: validates JWT via Supabase Auth server (`auth.getUser()`),
 *   then loads role & active flag strictly from `public.admin_profiles` via
 *   `auth_user_id`. Never trusts `user_metadata` claims.
 * - In `sqlite` mode: validates opaque session token against `admin_sessions`.
 */
export async function getCurrentAdmin(): Promise<AdminUser | null> {
  if (isSupabaseAuthMode()) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error || !user) return null;
      return getDataLayer().adminUsers.findByAuthUserId(user.id);
    } catch {
      return null;
    }
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getAdminBySessionToken(token);
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  expiresAt: Date
) {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    path: "/",
    maxAge: 0,
  });
}

export function hasRole(user: AdminUser, allowed: AdminRole[]): boolean {
  return allowed.includes(user.role);
}

export async function requireAdminApi(allowedRoles?: AdminRole[]): Promise<
  | { ok: true; admin: AdminUser }
  | { ok: false; response: NextResponse }
> {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }
  if (allowedRoles && !hasRole(admin, allowedRoles)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Insufficient permissions for this action" },
        { status: 403 }
      ),
    };
  }
  return { ok: true, admin };
}

export async function logAudit(params: {
  adminUserId: EntityId | null;
  action: string;
  entityType: string;
  entityId?: EntityId;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  await getDataLayer().auditLogs.create({
    admin_user_id: params.adminUserId,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId,
    details: params.details,
    ip_address: params.ipAddress,
  });
}
