import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  countAdminUsers,
  createAdminSession,
  isSupabaseAuthMode,
  logAudit,
} from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getClientIp, hashPassword, verifyCsrfOrigin } from "@/lib/security";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setupAdminSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    setupRequired: (await countAdminUsers()) === 0,
  });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  if ((await countAdminUsers()) > 0) {
    return NextResponse.json(
      { error: "Initial setup has already been completed. Please sign in." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = setupAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid setup fields." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const ip = getClientIp(req);
  const repo = getDataLayer();

  if (isSupabaseAuthMode()) {
    const adminSupabase = getSupabaseAdminClient();
    const { data: createdAuth, error: authErr } =
      await adminSupabase.auth.admin.createUser({
        email,
        password: parsed.data.password,
        email_confirm: true,
      });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { error: authErr?.message || "Could not create Supabase Auth administrator." },
        { status: 400 }
      );
    }

    let profileId: string | number;
    try {
      profileId = await repo.adminUsers.create({
        email,
        full_name: parsed.data.full_name,
        role: "super_admin",
        password_hash: null,
        auth_user_id: createdAuth.user.id,
      });
    } catch (err) {
      // Roll back Auth user if admin_profiles insert fails
      await adminSupabase.auth.admin.deleteUser(createdAuth.user.id);
      throw err;
    }

    const serverSupabase = await createSupabaseServerClient();
    await serverSupabase.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });

    await logAudit({
      adminUserId: profileId,
      action: "admin.setup_initial",
      entityType: "admin_user",
      entityId: profileId,
      details: { email, provider: "supabase_auth" },
      ipAddress: ip,
    });

    return NextResponse.json({
      user: { id: profileId, email, full_name: parsed.data.full_name, role: "super_admin" },
    });
  }

  // Legacy SQLite initial setup
  const userId = await repo.adminUsers.create({
    email,
    full_name: parsed.data.full_name,
    role: "super_admin",
    password_hash: hashPassword(parsed.data.password),
  });

  const { token, expiresAt } = await createAdminSession(
    userId,
    ip,
    req.headers.get("user-agent") || ""
  );

  await logAudit({
    adminUserId: userId,
    action: "admin.setup_initial",
    entityType: "admin_user",
    entityId: userId,
    details: { email },
    ipAddress: ip,
  });

  const res = NextResponse.json({
    user: { id: userId, email, full_name: parsed.data.full_name, role: "super_admin" },
  });
  attachSessionCookie(res, token, expiresAt);
  return res;
}
