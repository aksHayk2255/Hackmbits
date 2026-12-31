import { redirect } from "next/navigation";
import { ParticipantDashboardClient } from "@/components/ParticipantDashboardClient";
import { getCurrentParticipant } from "@/lib/participant-auth";

export const dynamic = "force-dynamic";

export default async function ParticipantDashboardPage() {
  const user = await getCurrentParticipant();
  if (!user) {
    redirect("/login");
  }
  return <ParticipantDashboardClient />;
}
