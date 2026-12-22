import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { parseEntityId } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = req.nextUrl;
  const eventIdParsed = parseEntityId(searchParams.get("event_id"));
  const status = searchParams.get("status") || undefined;
  const reviewRaw = searchParams.get("review_status");
  const reviewStatus =
    reviewRaw === "pending" || reviewRaw === "approved" || reviewRaw === "declined"
      ? reviewRaw
      : "all";
  const sampleRaw = searchParams.get("sample");
  const sample =
    sampleRaw === "only" || sampleRaw === "exclude" ? sampleRaw : "all";
  const search = (searchParams.get("q") || "").trim() || undefined;
  const limitRaw = Number(searchParams.get("limit") || 0);
  const offsetRaw = Number(searchParams.get("offset") || 0);

  const registrations = await getDataLayer().registrations.listAdmin({
    eventId: eventIdParsed ?? undefined,
    status,
    reviewStatus,
    sample,
    search,
    limit: Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined,
    offset: Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : undefined,
  });

  return NextResponse.json(
    { registrations },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
