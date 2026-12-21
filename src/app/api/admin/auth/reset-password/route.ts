import { NextRequest, NextResponse } from "next/server";
import { isSupabaseAuthMode } from "@/lib/auth";
import { env } from "@/lib/env";
import { checkRateLimit, getClientIp, verifyCsrfOrigin } from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

export const dynamic = "force-dynamic";

const resetSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit(`pwd-reset:${ip}`, 5, 600);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many reset requests. Retry in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  if (!isSupabaseAuthMode()) {
    return NextResponse.json(
      {
        error:
          "Email password reset requires Supabase Auth mode. In SQLite mode, ask a super_admin to reset your password.",
      },
      { status: 501 }
    );
  }

  // Always return a generic OK message to prevent account enumeration
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(parsed.data.email.toLowerCase(), {
      redirectTo: `${env.appBaseUrl}/admin/login`,
    });
  } catch {
    // swallow provider details to avoid enumeration
  }

  return NextResponse.json({
    ok: true,
    message:
      "If an active administrator account matches that email, a password reset link has been sent.",
  });
}
