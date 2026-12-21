import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAdminApi(["super_admin", "organizer", "verifier"]);
  if (!auth.ok) return auth.response;

  const statusFilter = req.nextUrl.searchParams.get("status") || "all";
  const submissions = await getDataLayer().payments.listAdmin(statusFilter);

  return NextResponse.json({ submissions });
}
