import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ParticipantDashboardClient } from "@/components/ParticipantDashboardClient";
import { env } from "@/lib/env";
import { getCurrentParticipant, PARTICIPANT_COOKIE_NAME } from "@/lib/participant-auth";

export const dynamic = "force-dynamic";

async function isParticipantAuthenticated(): Promise<boolean> {
  const backendOrigin = env.backendOrigin;
  if (backendOrigin) {
    const cookieStore = await cookies();
    const token = cookieStore.get(PARTICIPANT_COOKIE_NAME)?.value;
    if (!token) return false;
    try {
      const res = await fetch(`${backendOrigin}/api/participant/me`, {
        headers: { Cookie: `${PARTICIPANT_COOKIE_NAME}=${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  const user = await getCurrentParticipant();
  return Boolean(user);
}

export default async function ParticipantDashboardPage() {
  const authenticated = await isParticipantAuthenticated();
  if (!authenticated) {
    redirect("/login");
  }
  return <ParticipantDashboardClient />;
}
