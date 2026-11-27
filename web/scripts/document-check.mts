// Checks for the server-rendered business documents (quotations, orders,
// invoices, purchase orders). Run from web/ with:
//
//   npx tsx scripts/document-check.mts
//
// Later tasks append their own checks to this file: add a `check(...)` call in
// main() below and keep the existing company constants check first.
import { COMPANY } from "../src/lib/company";
import { canViewDocument } from "../src/lib/document-access";
import { buildDocument, type BusinessDocument } from "../src/lib/document-model";
import { renderDocumentPdf } from "../src/components/document-pdf";

const failures: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
  if (!ok) failures.push(name);
}

// Structural comparison that ignores object key order, so a mapper test pins the
// document's contents rather than the order the fields happened to be written in.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function checkDocument(name: string, actual: BusinessDocument, expected: BusinessDocument) {
  const got = canonical(actual);
  const want = canonical(expected);
  check(name, got === want, got === want ? "" : `expected ${want}, got ${got}`);
}

async function main() {
  // The letterhead already printed by the order, invoice and purchase-order
  // screens. These strings are pinned so the PDFs cannot drift from them.
  const expected = [
    ["name", "QSA Industries"],
    ["tagline", "Poultry feed manufacturer"],
    ["gstin", "27AAAAA0000A1Z5"],
    ["phone", "+91 00000 00000"],
    ["email", "info@qsa-industries.in"],
    ["markBackground", "#e3ece4"],
    ["markColor", "#58765d"],
  ] as const;

  const mismatches = expected
    .filter(([field, value]) => COMPANY[field] !== value)
    .map(([field, value]) => `${field}: expected ${JSON.stringify(value)}, got ${JSON.stringify(COMPANY[field])}`);

  check("company constants match the existing letterhead", mismatches.length === 0, mismatches.join("; "));

  // --- business document mapper ----------------------------------------------
  //
  // Representative rows shaped like the loaders in src/lib/data.ts return them.
  // The expectations below are the whole document, not a field or two: a mapper
  // that silently drops the filename or reorders the meta block should fail here.
  const purchaseOrder = {
    id: "po-1",
    po_number: "PO-2026-001",
    supplier_name: "Deccan Maize Traders",
    supplier_gstin: "27AAACD1234E1Z9",
    status: "partially_received",
    order_date: "2026-11-18",
    expected_date: "2026-11-25",
    total_amount: "12500.00",
    notes: "Deliver to gate 2.",
    received_at: "2026-11-20",
    purchase_order_lines: [
      {
        id: "pol-1",
        purchase_order_id: "po-1",
        product_id: "p-1",
        quantity: "100",
        unit_price: "80",
        line_total: "8000",
        quantity_received: "60",
        products: { name: "Maize", sku: "RM-MAIZE" },
      },
      {
        id: "pol-2",
        purchase_order_id: "po-1",
        product_id: "p-2",
        quantity: "50",
        unit_price: "90",
        line_total: "4500",
        quantity_received: "0",
        products: null,
      },
    ],
  };

  checkDocument("purchase order maps supplier, lines and totals", buildDocument("purchase-order", purchaseOrder), {
    type: "purchase-order",
    title: "Purchase Order",
    number: "PO-2026-001",
    date: "18 Nov 2026",
    partyLabel: "Supplier",
    partyName: "Deccan Maize Traders",
    partyDetail: "GSTIN: 27AAACD1234E1Z9",
    meta: [
      { label: "Status", value: "Partially Received" },
      { label: "Expected delivery", value: "25 Nov 2026" },
      { label: "Received", value: "20 Nov 2026" },
    ],
    lines: [
      { description: "Maize", sku: "RM-MAIZE", quantity: "100", unitPrice: "Rs. 80", amount: "Rs. 8,000" },
      { description: "Product", sku: null, quantity: "50", unitPrice: "Rs. 90", amount: "Rs. 4,500" },
    ],
    taxable: null,
    gst: null,
    total: "Rs. 12,500",
    notes: "Deliver to gate 2.",
    filename: "purchase-order-PO-2026-001.pdf",
  });

  const salesOrder = {
    id: "a1b2c3d4-0000-4000-8000-000000000000",
    dealer_id: "dealer-1",
    sales_rep_id: "rep-1",
    status: "pending_director_approval",
    total_amount: "9000.00",
    credit_override: false,
    created_at: "2026-11-21",
    requested_delivery_date: "2026-11-28",
    dispatch_date: null,
    tracking_note: "Call before dispatch.",
    delivery_status: "not_dispatched",
    delivered_at: null,
    dealer: { name: "Godavari Feeds" },
    order_items: [
      {
        id: "oi-1",
        order_id: "a1b2c3d4-0000-4000-8000-000000000000",
        product_id: "p-1",
        quantity: "60",
        unit_price: "100",
        line_total: "6000",
        product: { name: "Layer Feed", sku: "FG-LAYER" },
      },
      {
        id: "oi-2",
        order_id: "a1b2c3d4-0000-4000-8000-000000000000",
        product_id: "p-2",
        quantity: "30",
        unit_price: "100",
        line_total: "3000",
        product: null,
      },
    ],
  };

  checkDocument(
    "sales order maps dealer and lines",
    buildDocument("sales-order", salesOrder, { dealerName: "Godavari Feeds" }),
    {
      type: "sales-order",
      title: "Sales Order",
      number: "A1B2C3D4",
      date: "21 Nov 2026",
      partyLabel: "Bill to / dealer",
      partyName: "Godavari Feeds",
      partyDetail: null,
      meta: [
        { label: "Status", value: "Pending Director Approval" },
        { label: "Requested delivery", value: "28 Nov 2026" },
        { label: "Dispatch date", value: "—" },
      ],
      lines: [
        { description: "Layer Feed", sku: "FG-LAYER", quantity: "60", unitPrice: "Rs. 100", amount: "Rs. 6,000" },
        { description: "Product", sku: null, quantity: "30", unitPrice: "Rs. 100", amount: "Rs. 3,000" },
      ],
      taxable: null,
      gst: null,
      total: "Rs. 9,000",
      notes: "Call before dispatch.",
      filename: "sales-order-A1B2C3D4.pdf",
    },
  );

  const invoice = {
    id: "inv-1",
    order_id: "a1b2c3d4-0000-4000-8000-000000000000",
    dealer_id: "dealer-1",
    invoice_number: "INV-2026-0042",
    taxable_amount: "7627.12",
    gst_amount: "1372.88",
    total_amount: "9000.00",
    invoice_date: "2026-11-22",
    created_at: "2026-11-22T10:00:00Z",
    // getInvoices() joins dealers.name AS dealer_name; the mapper must fall back
    // to it when the caller has no related dealer object to hand.
    dealer_name: "Godavari Feeds",
  };

  checkDocument(
    "invoice with linked order includes its lines",
    buildDocument("invoice", invoice, { order: salesOrder }),
    {
      type: "invoice",
      title: "Tax Invoice",
      number: "INV-2026-0042",
      date: "22 Nov 2026",
      partyLabel: "Bill to",
      partyName: "Godavari Feeds",
      partyDetail: null,
      meta: [
        { label: "Order", value: "a1b2c3d4-0000-4000-8000-000000000000" },
        { label: "Invoice ID", value: "inv-1" },
      ],
      lines: [
        { description: "Layer Feed", sku: "FG-LAYER", quantity: "60", unitPrice: "Rs. 100", amount: "Rs. 6,000" },
        { description: "Product", sku: null, quantity: "30", unitPrice: "Rs. 100", amount: "Rs. 3,000" },
      ],
      taxable: "Rs. 7,627.12",
      gst: "Rs. 1,372.88",
      total: "Rs. 9,000",
      notes: null,
      filename: "invoice-INV-2026-0042.pdf",
    },
  );

  checkDocument(
    "invoice without linked order reports no lines and no dealer name",
    buildDocument("invoice", { ...invoice, dealer_name: null }, {}),
    {
      type: "invoice",
      title: "Tax Invoice",
      number: "INV-2026-0042",
      date: "22 Nov 2026",
      partyLabel: "Bill to",
      partyName: "Dealer not recorded",
      partyDetail: null,
      meta: [
        { label: "Order", value: "a1b2c3d4-0000-4000-8000-000000000000" },
        { label: "Invoice ID", value: "inv-1" },
      ],
      lines: [],
      taxable: "Rs. 7,627.12",
      gst: "Rs. 1,372.88",
      total: "Rs. 9,000",
      notes: null,
      filename: "invoice-INV-2026-0042.pdf",
    },
  );

  const creditNote = {
    id: "cn-1",
    note_number: "CN-2026-0007",
    dealer_id: "dealer-1",
    invoice_id: "inv-1",
    note_type: "credit",
    reason: "Short supply adjustment.",
    amount: "500.00",
    gst_amount: "90.00",
    total_amount: "590.00",
    created_at: "2026-11-23",
  };

  checkDocument(
    "credit note reads dealer name and renders reason",
    buildDocument("credit-note", creditNote, { dealerName: "Krishna Agro" }),
    {
      type: "credit-note",
      title: "Credit Note",
      number: "CN-2026-0007",
      date: "23 Nov 2026",
      partyLabel: "Bill to",
      partyName: "Krishna Agro",
      partyDetail: null,
      meta: [
        { label: "Note type", value: "credit" },
        { label: "Invoice", value: "inv-1" },
      ],
      lines: [],
      taxable: "Rs. 500",
      gst: "Rs. 90",
      total: "Rs. 590",
      notes: "Short supply adjustment.",
      filename: "credit-note-CN-2026-0007.pdf",
    },
  );

  const debitNote = {
    ...creditNote,
    id: "dn-1",
    note_number: "DN-2026-0003",
    invoice_id: null,
    note_type: "debit",
    reason: "Freight recovered.",
    dealer_name: "Krishna Agro",
  };

  checkDocument(
    "debit note is titled and named as a debit note",
    buildDocument("credit-note", debitNote),
    {
      type: "credit-note",
      title: "Debit Note",
      number: "DN-2026-0003",
      date: "23 Nov 2026",
      partyLabel: "Bill to",
      partyName: "Krishna Agro",
      partyDetail: null,
      meta: [
        { label: "Note type", value: "debit" },
        { label: "Invoice", value: "—" },
      ],
      lines: [],
      taxable: "Rs. 500",
      gst: "Rs. 90",
      total: "Rs. 590",
      notes: "Freight recovered.",
      filename: "debit-note-DN-2026-0003.pdf",
    },
  );

  console.log("");

  // --- business document access ----------------------------------------------
  //
  // The roles match the page guards, and a dealer is scoped to their own rows.
  // A missing dealer_id must deny rather than fall through as "no owner".
  const dealer = { role: "dealer", dealer_id: "dealer-1" } as const;
  const salesRep = { role: "sales_rep", dealer_id: null } as const;

  check("dealer denied for credit notes", canViewDocument(dealer, "credit-note", creditNote) === false);

  check(
    "dealer denied another dealer's sales order",
    canViewDocument(dealer, "sales-order", { ...salesOrder, dealer_id: "dealer-2" }) === false &&
      canViewDocument(dealer, "sales-order", { ...salesOrder, dealer_id: undefined }) === false,
  );

  check("dealer allowed own invoice", canViewDocument(dealer, "invoice", invoice) === true);

  check("sales_rep denied purchase orders", canViewDocument(salesRep, "purchase-order", purchaseOrder) === false);

  console.log("");

  // --- PDF template -----------------------------------------------------------
  //
  // The template has to survive the real renderer, not just typecheck: these
  // assertions read the bytes the server will hand to the browser, so a template
  // that throws, returns a string, or produces an empty file fails here.
  const pdfSample: BusinessDocument = {
    type: "invoice",
    title: "Tax Invoice",
    number: "INV-2026-0042",
    date: "22 Nov 2026",
    partyLabel: "Bill to",
    partyName: "Godavari Feeds",
    partyDetail: null,
    meta: [
      { label: "Order", value: "a1b2c3d4-0000-4000-8000-000000000000" },
      { label: "Invoice ID", value: "inv-1" },
    ],
    lines: [
      { description: "Layer Feed", sku: "FG-LAYER", quantity: "60", unitPrice: "Rs. 100", amount: "Rs. 6,000" },
      { description: "Product", sku: null, quantity: "30", unitPrice: "Rs. 100", amount: "Rs. 3,000" },
    ],
    taxable: "Rs. 7,627.12",
    gst: "Rs. 1,372.88",
    total: "Rs. 9,000",
    notes: null,
    filename: "invoice-INV-2026-0042.pdf",
  };

  const pdf = await renderDocumentPdf(pdfSample);

  check(
    "rendered bytes are a real PDF",
    Buffer.isBuffer(pdf) && pdf.subarray(0, 5).toString() === "%PDF-" && pdf.length > 1000,
    `buffer=${Buffer.isBuffer(pdf)} length=${pdf.length}`,
  );

  console.log("");
  if (failures.length) {
    console.log(`${failures.length} FAILED: ${failures.join("; ")}`);
    process.exit(1);
  }
  console.log("all document checks passed");
}

await main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
