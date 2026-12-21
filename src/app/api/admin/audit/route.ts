import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  const logs = await getDataLayer().auditLogs.listRecent(150);
  return NextResponse.json({ logs });
}
