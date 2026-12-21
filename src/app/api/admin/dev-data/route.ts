import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { getSampleCounts, getTemplateReadinessReport } from "@/lib/repositories";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  const [sampleCounts, readiness] = await Promise.all([
    getSampleCounts(),
    getTemplateReadinessReport(),
  ]);

  return NextResponse.json({
    sampleCounts,
    readiness,
  });
}

export async function DELETE(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const auth = await requireAdminApi(["super_admin"]);
  if (!auth.ok) return auth.response;

  const deleted = await getDataLayer().system.clearSampleData();

  await logAudit({
    adminUserId: auth.admin.id,
    action: "dev_data.cleared_samples",
    entityType: "database",
    details: { ...deleted },
    ipAddress: getClientIp(req),
  });

  const [sampleCounts, readiness] = await Promise.all([
    getSampleCounts(),
    getTemplateReadinessReport(),
  ]);

  return NextResponse.json({
    deleted,
    sampleCounts,
    readiness,
  });
}
