import { NextRequest, NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";
import {
  attachParticipantCookie,
  createParticipantSession,
} from "@/lib/participant-auth";
import {
  checkRateLimit,
  getClientIp,
  verifyCsrfOrigin,
  verifyPassword,
} from "@/lib/security";
import { loginSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`part-login:${ip}`, 15, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Retry in ${limit.retryAfterSeconds}s.` },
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
      { error: "Enter a valid email and password." },
      { status: 400 }
    );
  }

  try {
    const account = await getDataLayer().participantAuth.findByEmailWithHash(
      parsed.data.email.toLowerCase()
    );
    if (!account || !account.active || !verifyPassword(parsed.data.password, account.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const { token, expiresAt } = await createParticipantSession(
      account.id,
      ip,
      req.headers.get("user-agent") || ""
    );

    const res = NextResponse.json({
      ok: true,
      user: {
        id: account.id,
        full_name: account.full_name,
        email: account.email,
        phone: account.phone,
        college: account.college,
      },
    });
    attachParticipantCookie(res, token, expiresAt);
    return res;
  } catch (err) {
    if (err instanceof Error && err.message === "PARTICIPANT_SCHEMA_MISSING") {
      return NextResponse.json(
        {
          error:
            "Apply migration supabase/migrations/20261230000007_hackmbits_participant_accounts.sql in Supabase SQL Editor to enable participant login.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Login failed. Please try again." },
      { status: 500 }
    );
  }
}
