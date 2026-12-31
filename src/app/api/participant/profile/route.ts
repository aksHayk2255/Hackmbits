import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDataLayer } from "@/lib/data";
import { getCurrentParticipant } from "@/lib/participant-auth";
import { verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required.").max(120),
  phone: z.string().trim().min(7, "Enter a valid phone number.").max(24),
  college: z.string().trim().min(2, "College name is required.").max(200),
});

export async function PUT(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentParticipant();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile details." },
      { status: 400 }
    );
  }

  await getDataLayer().participantAuth.updateProfile(user.id, parsed.data);
  return NextResponse.json({ ok: true });
}
