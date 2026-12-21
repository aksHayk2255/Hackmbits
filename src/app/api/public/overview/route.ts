import { NextResponse } from "next/server";
import {
  getPublishedAnnouncements,
  getPublishedEvents,
  getSettingsMap,
} from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function GET() {
  const [settings, events, announcements] = await Promise.all([
    getSettingsMap(),
    getPublishedEvents(),
    getPublishedAnnouncements(20),
  ]);

  return NextResponse.json({
    settings,
    events,
    announcements,
  });
}
