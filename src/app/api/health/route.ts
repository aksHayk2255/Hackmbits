import { NextResponse } from "next/server";
import { getDataLayer } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getDataLayer().system.ping();
    return NextResponse.json({
      status: "ok",
      service: "iedc-eventhub",
      provider: getDataLayer().provider,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        error: err instanceof Error ? err.message : "Database unavailable",
      },
      { status: 500 }
    );
  }
}
