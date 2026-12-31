import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDataLayer } from "./data";
import type { ParticipantAccount } from "./data/contracts";
import { env } from "./env";
import { generateOpaqueToken, sha256Hex } from "./security";

export const PARTICIPANT_COOKIE_NAME = "hackmbits_participant_session";
const SESSION_TTL_HOURS = 24;

export async function createParticipantSession(
  participantId: string | number,
  ipAddress: string,
  userAgent: string
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateOpaqueToken(32);
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);

  await getDataLayer().participantAuth.createSession({
    tokenHash,
    participantId,
    expiresAtIso: expiresAt.toISOString(),
    ipAddress,
    userAgent,
  });

  return { token, expiresAt };
}

export async function deleteParticipantSession(token: string | undefined): Promise<void> {
  if (!token) return;
  await getDataLayer().participantAuth.deleteSessionByTokenHash(sha256Hex(token));
}

export async function getCurrentParticipant(): Promise<ParticipantAccount | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PARTICIPANT_COOKIE_NAME)?.value;
    if (!token) return null;
    return await getDataLayer().participantAuth.findBySessionTokenHash(sha256Hex(token));
  } catch {
    return null;
  }
}

export function attachParticipantCookie(
  res: NextResponse,
  token: string,
  expiresAt: Date
) {
  res.cookies.set(PARTICIPANT_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    path: "/",
    expires: expiresAt,
  });
}

export function clearParticipantCookie(res: NextResponse) {
  res.cookies.set(PARTICIPANT_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    path: "/",
    maxAge: 0,
  });
}
