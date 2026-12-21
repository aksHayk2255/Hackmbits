import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  createAdminSession,
  isSupabaseAuthMode,
  logAudit,
} from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import {
  checkRateLimit,
  getClientIp,
  verifyCsrfOrigin,
  verifyPassword,
} from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`login:${ip}`, 10, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Please retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid email and password." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const repo = getDataLayer();

  if (isSupabaseAuthMode()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      await logAudit({
        adminUserId: null,
        action: "admin.login_failed",
        entityType: "admin_user",
        entityId: email,
        ipAddress: ip,
      });
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    // Resolve role strictly from trusted admin_profiles table (never user_metadata)
    const admin = await repo.adminUsers.findByAuthUserId(data.user.id);
    if (!admin || !admin.active) {
      await supabase.auth.signOut();
      await logAudit({
        adminUserId: admin?.id ?? null,
        action: "admin.login_denied_inactive_or_unlinked",
        entityType: "admin_user",
        entityId: email,
        ipAddress: ip,
      });
      return NextResponse.json(
        { error: "Account is not authorized or has been deactivated." },
        { status: 403 }
      );
    }

    await repo.adminUsers.updateLastLogin(admin.id);
    await logAudit({
      adminUserId: admin.id,
      action: "admin.login_success",
      entityType: "admin_user",
      entityId: admin.id,
      ipAddress: ip,
    });

    return NextResponse.json({
      user: {
        id: admin.id,
        email: admin.email,
        full_name: admin.full_name,
        role: admin.role,
      },
    });
  }

  // Legacy SQLite scrypt session login
  const user = await repo.adminUsers.findByEmailWithHash(email);

  if (!user || !user.active || !verifyPassword(parsed.data.password, user.password_hash)) {
    await logAudit({
      adminUserId: null,
      action: "admin.login_failed",
      entityType: "admin_user",
      entityId: email,
      ipAddress: ip,
    });
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const { token, expiresAt } = await createAdminSession(
    user.id,
    ip,
    req.headers.get("user-agent") || ""
  );

  await logAudit({
    adminUserId: user.id,
    action: "admin.login_success",
    entityType: "admin_user",
    entityId: user.id,
    ipAddress: ip,
  });

  const res = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
    },
  });
  attachSessionCookie(res, token, expiresAt);
  return res;
}
