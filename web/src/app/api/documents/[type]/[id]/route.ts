// The PDF twin of the business-document screens. The HTML pages at
// /sales/orders/[id], /internal/finance/invoices/[id] and /internal/purchasing/[id]
// already print these documents; this route answers the same records as a real
// PDF for view and download.
//
// Two things are easy to get wrong and both are load-bearing here:
//
//   * Authorisation must match the page, not the route's convenience. A PDF that
//     skips canViewDocument turns the download into a way around the screen.
//   * A filename is a response header value. Anything outside [A-Za-z0-9._-] is
//     stripped before it reaches Content-Disposition, so a quote or newline in a
//     note number cannot split the header.
import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { getInvoices, getOrders, getPurchaseOrders } from "@/lib/data";
import { query } from "@/lib/db";
import { canViewDocument } from "@/lib/document-access";
import { buildDocument, type DocumentType } from "@/lib/document-model";
import { renderDocumentPdf } from "@/components/document-pdf";

// @react-pdf/renderer needs the Node runtime; it does not run on the edge.
export const runtime = "nodejs";

const DOCUMENT_TYPES = ["purchase-order", "sales-order", "invoice", "credit-note"] as const;

function isDocumentType(value: string): value is DocumentType {
  return (DOCUMENT_TYPES as readonly string[]).includes(value);
}

function safeFilename(filename: string): string {
  const cleaned = filename.replace(/[^A-Za-z0-9._-]/g, "");
  return cleaned.length ? cleaned : "document.pdf";
}

// The register loaders already join the names and nest the lines each mapper
// prints, so a row is loaded the same way its page loads it rather than by a
// second, subtly different query.
async function loadRow(type: DocumentType, id: string): Promise<unknown> {
  switch (type) {
    case "purchase-order":
      return (await getPurchaseOrders()).find((row) => row.id === id) ?? null;
    case "sales-order":
      return (await getOrders()).find((row) => row.id === id) ?? null;
    case "invoice":
      return (await getInvoices()).find((row) => row.id === id) ?? null;
    case "credit-note": {
      // credit_notes has no loader in data.ts; this is the same join the register
      // page uses, so the PDF and the register name the dealer identically.
      const rows = await query<{ dealer_name?: string | null }>(
        "SELECT cn.*, d.name AS dealer_name FROM credit_notes cn LEFT JOIN dealers d ON d.id = cn.dealer_id WHERE cn.id = ?",
        [id],
      );
      return rows[0] ?? null;
    }
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string; id: string }> },
) {
  const profile = await getProfile();
  // API callers get a status, never a redirect to the login page.
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { type, id } = await params;
  // Reject an unknown type before it reaches buildDocument or canViewDocument:
  // both index by type and would otherwise fail in a less legible way.
  if (!isDocumentType(type)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const row = await loadRow(type, id);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // A document the caller may not see is indistinguishable from one that does
  // not exist, so an unauthorised probe learns nothing about the id.
  if (!canViewDocument(profile, type, row)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let document;
  if (type === "credit-note") {
    document = buildDocument(type, row, {
      dealerName: (row as { dealer_name?: string | null }).dealer_name ?? null,
    });
  } else if (type === "invoice") {
    // An invoice carries no lines of its own; its order does. Loading the order
    // lets the mapper print them, and a missing order is reported as "No linked
    // order lines" rather than as an empty invoice.
    const orderId = (row as { order_id?: string | null }).order_id ?? null;
    const order = orderId ? (await getOrders()).find((candidate) => candidate.id === orderId) ?? null : null;
    document = buildDocument(type, row, { order });
  } else {
    // Sales orders and purchase orders already carry their dealer/supplier and
    // lines, so there is nothing related to pass.
    document = buildDocument(type, row);
  }

  const pdf = await renderDocumentPdf(document);
  const filename = safeFilename(document.filename);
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
