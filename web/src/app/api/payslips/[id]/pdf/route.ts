// The PDF twin of the payslip register: the same stored snapshot the generate
// API wrote, rendered on demand for viewing and downloading.
//
// Legacy slips have no snapshot (slip_data IS NULL) and there is nothing to
// render from their summary columns, so they answer 404 rather than a partial
// PDF. A filename is a header value: anything outside [A-Za-z0-9._-] is stripped
// before it reaches Content-Disposition.
import { NextResponse } from "next/server";
import { getProfile, admitsRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { parsePayslipSnapshot } from "@/lib/payslip";
import { renderPayslipPdf } from "@/components/payslip-pdf";

// @react-pdf/renderer needs the Node runtime; it does not run on the edge.
export const runtime = "nodejs";

function safeFilename(filename: string): string {
  const cleaned = filename.replace(/[^A-Za-z0-9._-]/g, "");
  return cleaned.length ? cleaned : "payslip.pdf";
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const profile = await getProfile();
  // API callers get a status, never a redirect to the login or unauthorized page.
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!admitsRole(profile.role, ["admin", "finance"] as const)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // params is a promise in this version of Next.js; see
  // node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md
  const { id } = await ctx.params;
  const rows = await query<{ slip_data: string | null }>(
    "SELECT slip_data FROM payslips WHERE id = ? LIMIT 1",
    [id],
  );
  const slip = parsePayslipSnapshot(rows[0]?.slip_data);
  if (!slip) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const pdf = await renderPayslipPdf(slip);
  const filename = safeFilename(`${slip.slipNumber}.pdf`);
  const download = new URL(request.url).searchParams.get("download") === "1";
  const disposition = `${download ? "attachment" : "inline"}; filename="${filename}"`;

  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition,
      "Cache-Control": "no-store",
    },
  });
}
