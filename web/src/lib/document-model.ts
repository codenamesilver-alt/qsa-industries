// The pure mapping from a database row to the display shape a business document
// prints. No database, no React, no side effects: the same values feed the HTML
// page today and the generated PDF next, and this is where the "Rs." prefix and
// the pinned filenames live so the two cannot drift.
import type { InvoiceRow, OrderRow, PurchaseOrderRow } from "./data";
import { formatDate, formatNumber, statusLabel } from "./format";

export type DocumentType = "purchase-order" | "sales-order" | "invoice" | "credit-note";

export type BusinessDocumentLine = {
  description: string;
  sku: string | null;
  quantity: string | null;
  unitPrice: string | null;
  amount: string;
};

export type BusinessDocument = {
  type: DocumentType;
  title: string;
  number: string;
  date: string;
  partyLabel: string;
  partyName: string;
  partyDetail: string | null;
  meta: { label: string; value: string }[];
  lines: BusinessDocumentLine[];
  taxable: string | null;
  gst: string | null;
  total: string;
  notes: string | null;
  filename: string;
};

// A line as either loader hands it over: purchase orders nest the product under
// `products`, order items under `product`. Only the fields the document prints
// are named, so both shapes narrow to the same mapper.
type DocumentItem = {
  product?: { name?: string | null; sku?: string | null } | null;
  products?: { name?: string | null; sku?: string | null } | null;
  quantity?: number | string | null;
  unit_price?: number | string | null;
  line_total?: number | string | null;
};

// The credit-note register is read as a plain row; data.ts exports no row type
// for it, so the fields this mapper uses are stated here. dealer_name is the
// value the register query joins, and is optional because a note whose dealer
// has since been removed still has to print.
type CreditNoteRow = {
  id: string;
  note_number: string;
  dealer_id: string;
  invoice_id: string | null;
  note_type: string;
  reason: string | null;
  amount: number | string;
  gst_amount: number | string;
  total_amount: number | string;
  created_at: string;
  dealer_name?: string | null;
};

// The joined dealer name the list loaders add on top of the base row.
type SalesOrderRow = OrderRow & { dealer_name?: string | null };
type InvoiceDocumentRow = InvoiceRow & { dealer_name?: string | null };

type DocumentRelated = {
  dealerName?: string | null;
  order?: { order_items?: readonly DocumentItem[] | null } | null;
};

function rupees(value: number | string | null | undefined): string {
  return `Rs. ${formatNumber(value)}`;
}

function toLine(item: DocumentItem): BusinessDocumentLine {
  const product = item.product ?? item.products;
  return {
    description: product?.name ?? "Product",
    sku: product?.sku ?? null,
    quantity: formatNumber(item.quantity),
    unitPrice: rupees(item.unit_price),
    amount: rupees(item.line_total),
  };
}

function purchaseOrderDocument(row: PurchaseOrderRow): BusinessDocument {
  const meta = [
    { label: "Status", value: statusLabel(row.status) },
    { label: "Expected delivery", value: formatDate(row.expected_date) },
  ];
  if (row.received_at) {
    meta.push({ label: "Received", value: formatDate(row.received_at) });
  }

  return {
    type: "purchase-order",
    title: "Purchase Order",
    number: row.po_number,
    date: formatDate(row.order_date),
    partyLabel: "Supplier",
    partyName: row.supplier_name,
    partyDetail: `GSTIN: ${row.supplier_gstin ?? "—"}`,
    meta,
    lines: (row.purchase_order_lines ?? []).map(toLine),
    taxable: null,
    gst: null,
    total: rupees(row.total_amount),
    notes: row.notes,
    filename: `purchase-order-${row.po_number}.pdf`,
  };
}

function salesOrderDocument(row: SalesOrderRow, related: DocumentRelated | undefined): BusinessDocument {
  const number = row.id.slice(0, 8).toUpperCase();

  return {
    type: "sales-order",
    title: "Sales Order",
    number,
    date: formatDate(row.created_at),
    partyLabel: "Bill to / dealer",
    partyName: related?.dealerName ?? row.dealer_name ?? "—",
    partyDetail: null,
    meta: [
      { label: "Status", value: statusLabel(row.status) },
      { label: "Requested delivery", value: formatDate(row.requested_delivery_date) },
      { label: "Dispatch date", value: formatDate(row.dispatch_date) },
    ],
    lines: (row.order_items ?? []).map(toLine),
    taxable: null,
    gst: null,
    total: rupees(row.total_amount),
    notes: row.tracking_note,
    filename: `sales-order-${number}.pdf`,
  };
}

function invoiceDocument(row: InvoiceDocumentRow, related: DocumentRelated | undefined): BusinessDocument {
  return {
    type: "invoice",
    title: "Tax Invoice",
    number: row.invoice_number,
    date: formatDate(row.invoice_date),
    partyLabel: "Bill to",
    partyName: related?.dealerName ?? row.dealer_name ?? "Dealer not recorded",
    partyDetail: null,
    meta: [
      { label: "Order", value: row.order_id },
      { label: "Invoice ID", value: row.id },
    ],
    // The invoice row carries no lines of its own. When the caller has loaded the
    // linked order they are printed; otherwise the renderer states there are none
    // rather than inventing an empty total.
    lines: (related?.order?.order_items ?? []).map(toLine),
    taxable: rupees(row.taxable_amount),
    gst: rupees(row.gst_amount),
    total: rupees(row.total_amount),
    notes: null,
    filename: `invoice-${row.invoice_number}.pdf`,
  };
}

function creditNoteDocument(row: CreditNoteRow, related: DocumentRelated | undefined): BusinessDocument {
  const isDebit = row.note_type === "debit";

  return {
    type: "credit-note",
    title: isDebit ? "Debit Note" : "Credit Note",
    number: row.note_number,
    date: formatDate(row.created_at),
    partyLabel: "Bill to",
    partyName: related?.dealerName ?? row.dealer_name ?? "Dealer not recorded",
    partyDetail: null,
    meta: [
      { label: "Note type", value: row.note_type },
      { label: "Invoice", value: row.invoice_id ?? "—" },
    ],
    lines: [],
    taxable: rupees(row.amount),
    gst: rupees(row.gst_amount),
    total: rupees(row.total_amount),
    notes: row.reason,
    filename: `${isDebit ? "debit-note" : "credit-note"}-${row.note_number}.pdf`,
  };
}

export function buildDocument(
  type: DocumentType,
  row: unknown,
  related?: DocumentRelated,
): BusinessDocument {
  switch (type) {
    case "purchase-order":
      return purchaseOrderDocument(row as PurchaseOrderRow);
    case "sales-order":
      return salesOrderDocument(row as SalesOrderRow, related);
    case "invoice":
      return invoiceDocument(row as InvoiceDocumentRow, related);
    case "credit-note":
      return creditNoteDocument(row as CreditNoteRow, related);
  }
}
