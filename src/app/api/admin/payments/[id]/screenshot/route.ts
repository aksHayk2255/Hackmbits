import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDataLayer } from "@/lib/data";
import { readStoredPaymentScreenshot } from "@/lib/uploads";
import { parseEntityId } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  // Only active super_admin and verifier roles may retrieve private receipt screenshots
  const auth = await requireAdminApi(["super_admin", "verifier"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const submissionId = parseEntityId(id);
  if (!submissionId) {
    return NextResponse.json({ error: "Invalid submission ID." }, { status: 400 });
  }

  const row = await getDataLayer().payments.findScreenshot(submissionId);
  if (!row || !row.screenshot_path) {
    return NextResponse.json({ error: "Screenshot not found." }, { status: 404 });
  }

  const fileBytes = await readStoredPaymentScreenshot(row.screenshot_path);
  if (!fileBytes) {
    return NextResponse.json({ error: "Screenshot file missing in storage." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(fileBytes), {
    status: 200,
    headers: {
      "Content-Type": row.screenshot_mime || "image/png",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
