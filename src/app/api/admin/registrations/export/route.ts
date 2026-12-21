import { NextResponse } from "next/server";
import { logAudit, requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { escapeCsvCell } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi(["super_admin", "organizer"]);
  if (!auth.ok) return auth.response;

  const rows = await getDataLayer().registrations.listForCsvExport();

  const headers = [
    "Registration Code",
    "Event",
    "Team Code",
    "Team Name",
    "Institution",
    "Track",
    "Status",
    "Amount Due",
    "Sample Record",
    "Leader Name",
    "Leader Email",
    "Leader Phone",
    "Member Count",
    "Created At",
  ];

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.registration_code,
        r.event_title,
        r.team_code,
        r.team_name,
        r.institution,
        r.track,
        r.status,
        r.amount_due,
        r.is_sample ? "YES" : "NO",
        r.leader_name,
        r.leader_email,
        r.leader_phone,
        r.member_count,
        r.created_at,
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  await logAudit({
    adminUserId: auth.admin.id,
    action: "registrations.csv_exported",
    entityType: "registration",
    details: { rowCount: rows.length },
  });

  return new NextResponse(lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="eventhub-registrations.csv"',
      "Cache-Control": "no-store",
    },
  });
}
