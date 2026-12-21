import { NextRequest, NextResponse } from "next/server";
import { isSupabaseAuthMode, logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { sendNotificationSafely } from "@/lib/email";
import { env } from "@/lib/env";
import { getSettingsMap } from "@/lib/repositories";
import { getClientIp, hashPassword, verifyCsrfOrigin } from "@/lib/security";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AdminRole } from "@/lib/types";
import { createAdminUserSchema, parseEntityId } from "@/lib/validation";

const VALID_ROLES: AdminRole[] = ["super_admin", "organizer", "verifier"];

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  const users = await getDataLayer().adminUsers.listAll();
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createAdminUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid admin user data." },
      { status: 400 }
    );
  }

  const repo = getDataLayer();
  const email = parsed.data.email.toLowerCase();
  if (await repo.adminUsers.existsByEmail(email)) {
    return NextResponse.json(
      { error: "An admin account with this email already exists." },
      { status: 409 }
    );
  }

  let newId: string | number;
  if (isSupabaseAuthMode()) {
    const adminSupabase = getSupabaseAdminClient();
    const { data: authCreated, error: authErr } =
      await adminSupabase.auth.admin.createUser({
        email,
        password: parsed.data.password,
        email_confirm: true,
      });
    if (authErr || !authCreated.user) {
      return NextResponse.json(
        { error: authErr?.message || "Could not create Supabase Auth user." },
        { status: 400 }
      );
    }
    try {
      newId = await repo.adminUsers.create({
        email,
        full_name: parsed.data.full_name,
        role: parsed.data.role,
        password_hash: null,
        auth_user_id: authCreated.user.id,
      });
    } catch (err) {
      await adminSupabase.auth.admin.deleteUser(authCreated.user.id);
      throw err;
    }
  } else {
    newId = await repo.adminUsers.create({
      email,
      full_name: parsed.data.full_name,
      role: parsed.data.role,
      password_hash: hashPassword(parsed.data.password),
    });
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "admin.user_created",
    entityType: "admin_user",
    entityId: newId,
    details: { email, role: parsed.data.role },
    ipAddress: getClientIp(req),
  });

  const settings = await getSettingsMap().catch(() => ({} as Record<string, string>));
  await sendNotificationSafely({
    to: email,
    template: "admin_invitation",
    branding: {
      eventName: settings.event_name || "[EVENT_NAME]",
      collegeName: settings.college_name,
      iedcName: settings.iedc_name,
      contactEmail: settings.contact_email,
      baseUrl: env.appBaseUrl,
    },
    data: {
      fullName: parsed.data.full_name,
      role: parsed.data.role,
    },
    dedupeKey: `admin_invite:${email}`,
  });

  return NextResponse.json({ id: newId, ok: true }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  let body: { id?: string | number; active?: boolean; role?: string; new_password?: string };
  try {
    body = (await req.json()) as {
      id?: string | number;
      active?: boolean;
      role?: string;
      new_password?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const userId = parseEntityId(body.id);
  if (!userId) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  const repo = getDataLayer();
  const target = await repo.adminUsers.findById(userId);
  if (!target) {
    return NextResponse.json({ error: "Admin user not found." }, { status: 404 });
  }

  const allAdmins = await repo.adminUsers.listAll();
  const activeSuperAdminCount = allAdmins.filter(
    (u) => u.role === "super_admin" && Boolean(u.active)
  ).length;
  const targetIsActiveSuperAdmin =
    target.role === "super_admin" && Boolean(target.active);

  if (typeof body.role === "string") {
    if (!VALID_ROLES.includes(body.role as AdminRole)) {
      return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    }
    const nextRole = body.role as AdminRole;
    if (
      targetIsActiveSuperAdmin &&
      nextRole !== "super_admin" &&
      activeSuperAdminCount <= 1
    ) {
      return NextResponse.json(
        { error: "Cannot demote the last active super_admin account." },
        { status: 400 }
      );
    }
    if (nextRole !== target.role) {
      await repo.adminUsers.updateRole(userId, nextRole);
    }
  }

  if (typeof body.active === "boolean") {
    if (String(userId) === String(auth.admin.id) && !body.active) {
      return NextResponse.json(
        { error: "You cannot deactivate your own admin account." },
        { status: 400 }
      );
    }
    if (targetIsActiveSuperAdmin && !body.active && activeSuperAdminCount <= 1) {
      return NextResponse.json(
        { error: "Cannot deactivate the last active super_admin account." },
        { status: 400 }
      );
    }
    await repo.adminUsers.updateActive(userId, body.active);

    if (isSupabaseAuthMode() && target.auth_user_id) {
      const adminSupabase = getSupabaseAdminClient();
      await adminSupabase.auth.admin.updateUserById(target.auth_user_id, {
        ban_duration: body.active ? "none" : "876000h",
      });
    } else if (!body.active) {
      await repo.adminUsers.deleteSessionsByUserId(userId);
    }
  }

  if (typeof body.new_password === "string" && body.new_password.length > 0) {
    if (body.new_password.length < 10) {
      return NextResponse.json(
        { error: "New password must be at least 10 characters long." },
        { status: 400 }
      );
    }
    if (isSupabaseAuthMode() && target.auth_user_id) {
      const adminSupabase = getSupabaseAdminClient();
      const { error } = await adminSupabase.auth.admin.updateUserById(
        target.auth_user_id,
        { password: body.new_password }
      );
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    } else {
      await repo.adminUsers.updatePasswordHash(userId, hashPassword(body.new_password));
    }
  }

  await logAudit({
    adminUserId: auth.admin.id,
    action: "admin.user_updated",
    entityType: "admin_user",
    entityId: userId,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
