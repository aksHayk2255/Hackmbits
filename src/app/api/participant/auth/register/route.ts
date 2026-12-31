import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDataLayer } from "@/lib/data";
import {
  attachParticipantCookie,
  createParticipantSession,
} from "@/lib/participant-auth";
import {
  checkRateLimit,
  getClientIp,
  hashPassword,
  verifyCsrfOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const signupSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name is required.").max(120),
    email: z.string().trim().email("Enter a valid email address.").max(180),
    phone: z.string().trim().min(7, "Enter a valid phone number.").max(24),
    college: z.string().trim().min(2, "College name is required.").max(200),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long.")
      .max(128),
    confirm_password: z.string().min(1, "Please confirm your password."),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`part-signup:${ip}`, 12, 300);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many signup attempts. Retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please check all fields." },
      { status: 400 }
    );
  }

  const repo = getDataLayer();
  const email = parsed.data.email.toLowerCase();

  try {
    if (await repo.participantAuth.existsByEmail(email)) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in." },
        { status: 409 }
      );
    }

    const participantId = await repo.participantAuth.create({
      full_name: parsed.data.full_name,
      email,
      phone: parsed.data.phone,
      college: parsed.data.college,
      password_hash: hashPassword(parsed.data.password),
    });

    const { token, expiresAt } = await createParticipantSession(
      participantId,
      ip,
      req.headers.get("user-agent") || ""
    );

    const res = NextResponse.json(
      {
        ok: true,
        user: {
          id: participantId,
          full_name: parsed.data.full_name,
          email,
          phone: parsed.data.phone,
          college: parsed.data.college,
        },
      },
      { status: 201 }
    );
    attachParticipantCookie(res, token, expiresAt);
    return res;
  } catch (err) {
    if (err instanceof Error && err.message === "PARTICIPANT_SCHEMA_MISSING") {
      return NextResponse.json(
        {
          error:
            "Apply migration supabase/migrations/20261230000007_hackmbits_participant_accounts.sql in Supabase SQL Editor to enable participant accounts.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Could not create account. Please try again." },
      { status: 500 }
    );
  }
}
