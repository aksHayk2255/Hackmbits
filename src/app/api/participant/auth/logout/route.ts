import { NextRequest, NextResponse } from "next/server";
import {
  clearParticipantCookie,
  deleteParticipantSession,
  PARTICIPANT_COOKIE_NAME,
} from "@/lib/participant-auth";
import { verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const token = req.cookies.get(PARTICIPANT_COOKIE_NAME)?.value;
  await deleteParticipantSession(token);
  const res = NextResponse.json({ ok: true });
  clearParticipantCookie(res);
  return res;
}
