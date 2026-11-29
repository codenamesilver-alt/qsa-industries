# Document PDF View and Download Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users open and download real PDF files for purchase orders, sales orders, invoices and credit notes, with a consistent QSA letterhead and obvious links in every register.

**Architecture:** One shared company-constants module, one pure mapper that normalises all four record types into a single business-document shape, one `@react-pdf/renderer` template, and one authenticated Next.js route handler that renders the bytes. `?view=1` (or no query) returns the PDF inline; `?download=1` returns the same bytes as an attachment. HTML pages and registers only gain links; their layout stays as-is.

**Tech Stack:** Next.js 16.4.6, React 19.2.8, TypeScript, `@react-pdf/renderer` 4.9.2, mysql2, `tsx` for check scripts, Python Playwright for HTTP/UI checks.

**Spec:** `docs/superpowers/specs/2026-11-27-document-pdf-download-design.md`

## Global Constraints

- `web/AGENTS.md` and `web/node_modules/next/AGENTS.md`: read the relevant guide under `web/node_modules/next/dist/docs/` before writing code. The route-handler and route-params guides have been read for this plan; re-read any other guide a task touches.
- Install exactly `@react-pdf/renderer@4.9.2` (React 19 peer is supported). Do not add any other runtime dependency.
- No database schema changes, no company-settings UI, no logo upload, no font asset.
- Centralise existing placeholder branding in `web/src/lib/company.ts`: `QSA Industries`, `Poultry feed manufacturer`, GSTIN `27AAAAA0000A1Z5`, phone `+91 00000 00000`, email `info@qsa-industries.in`, and the green "Q" tile colours `#e3ece4` / `#58765d`. Use these verbatim; do not invent replacements.
- PDF amounts use `Rs. ` prefix (bundled Helvetica has no ₹ glyph); HTML pages keep `₹`.
- PDF route runs with `export const runtime = "nodejs"`. Unauthenticated → `401`; forbidden or missing → `404`. Never redirect an API caller to an HTML page.
- Enrich from data already present in the database only. If a related row is absent, show an explicit placeholder (`Dealer not recorded`, `No linked order lines`) — never a raw ID or an invented value.
- The working tree already contains unrelated user changes (`HANDOFF.md`, `web/AGENTS.md`, `web/next.config.ts`, several forms, `web/package.json` lockfile, `.superpowers/`). Stage and commit **only** the files listed in each task's commit step.

## Review Focus

- **A dealer requests another dealer's sales order or invoice.** Expected: `404`, with no hint the record exists. Pinned by `canViewDocument` tests in Task 2 and HTTP test in Task 4.
- **An invoice has no linked order, or a credit note has no matching dealer.** Expected: PDF still renders, with `No linked order lines` / `Dealer not recorded`, and no crash. Pinned by `buildDocument` tests in Task 2.
- **`note_type = "debit"` credit note.** Expected: document titled "Debit Note" and filename `debit-note-...pdf`, not "Credit Note". Pinned by Task 2 mapper test and Task 4 filename-header test.
- **An unauthenticated user opens a View PDF link.** Expected: `401` with an empty/JSON body, not a 307 to `/login` that downloads HTML as a broken PDF. Pinned by Task 4 HTTP test.
- **View vs Download produce the same real PDF with the right disposition.** Expected: `%PDF-` magic bytes, `application/pdf`, `inline` by default and `attachment; filename="..."` with `?download=1`. Pinned by Task 3 renderer test and Task 4 HTTP test.

---

### Task 1: Branding constants and check harness

**Files:**
- Modify: `web/package.json`, `web/package-lock.json`
- Create: `web/src/lib/company.ts`
- Create: `web/scripts/document-check.mts`
- Test: `web/scripts/document-check.mts`

**Interfaces:**
- Consumes: nothing.
- Produces: `export const COMPANY` with fields `name`, `tagline`, `gstin`, `phone`, `email`, `markBackground`, `markColor`; `npx tsx scripts/document-check.mts` run from `web/` as the repeatable check entry point.

- [ ] **Step 1: Install the renderer dependency**

Run from `web/`: `npm install @react-pdf/renderer@4.9.2`

Expected: package and lockfile updated; `npm ls @react-pdf/renderer` reports `4.9.2`. If the running `next dev` process complains about a new dependency, restart it after installation.

- [ ] **Step 2: Write the failing check**

Create `web/scripts/document-check.mts` with a tiny assertion helper and a test named `company constants match the existing letterhead` asserting `COMPANY.name === "QSA Industries"`, `COMPANY.tagline === "Poultry feed manufacturer"`, `COMPANY.gstin === "27AAAAA0000A1Z5"`, `COMPANY.phone === "+91 00000 00000"`, `COMPANY.email === "info@qsa-industries.in"`, `COMPANY.markBackground === "#e3ece4"`, `COMPANY.markColor === "#58765d"`. Leave a comment that later tasks append tests to this file.

- [ ] **Step 3: Run it to verify it fails**

Run from `web/`: `npx tsx scripts/document-check.mts`
Expected: FAIL with "Cannot find module '../src/lib/company'" (or equivalent).

- [ ] **Step 4: Implement `web/src/lib/company.ts`**

Export `COMPANY` as a single frozen object with exactly the seven fields and values pinned in Step 2. No other exports, no functions.

- [ ] **Step 5: Run the check to verify it passes**

Run: `npx tsx scripts/document-check.mts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/package.json web/package-lock.json web/src/lib/company.ts web/scripts/document-check.mts
git commit -m "feat: add PDF renderer dependency and shared company letterhead constants"
```

---

### Task 2: Business document model and access rules

**Files:**
- Create: `web/src/lib/document-model.ts`
- Create: `web/src/lib/document-access.ts`
- Modify: `web/scripts/document-check.mts`
- Test: `web/scripts/document-check.mts`

**Interfaces:**
- Consumes: `formatDate`, `formatNumber`, `statusLabel` from `web/src/lib/format.ts`; types `PurchaseOrderRow`, `OrderRow`, `InvoiceRow` from `web/src/lib/data.ts`; credit-note rows are plain objects with fields `id`, `note_number`, `dealer_id`, `invoice_id`, `note_type`, `reason`, `amount`, `gst_amount`, `total_amount`, `created_at`, and optional `dealer_name`.
- Produces:
  - `export type DocumentType = "purchase-order" | "sales-order" | "invoice" | "credit-note"`
  - `export type BusinessDocumentLine = { description: string; sku: string | null; quantity: string | null; unitPrice: string | null; amount: string }`
  - `export type BusinessDocument = { type: DocumentType; title: string; number: string; date: string; partyLabel: string; partyName: string; partyDetail: string | null; meta: { label: string; value: string }[]; lines: BusinessDocumentLine[]; taxable: string | null; gst: string | null; total: string; notes: string | null; filename: string }`
  - `export function buildDocument(type: DocumentType, row: any, related?: { dealerName?: string | null; order?: any | null }): BusinessDocument`
  - `export function canViewDocument(profile: { role: UserRole; dealer_id: string | null }, type: DocumentType, row: any): boolean`

Mapping rules (all values are display strings):
- Purchase order: title `Purchase Order`; number `po_number`; date `order_date`; party label `Supplier`, name `supplier_name`, detail `GSTIN: <supplier_gstin>` or `GSTIN: —`; meta `Status` (`statusLabel(status)`), `Expected delivery` (`formatDate(expected_date)`), optionally `Received`; lines from `purchase_order_lines` with description `products.name ?? "Product"`, sku `products.sku ?? null`, quantity, `Rs. ` + unit price, `Rs. ` + line total; `taxable`/`gst` `null`; total `Rs. ` + `total_amount`; notes from `notes`; filename `purchase-order-<po_number>.pdf`.
- Sales order: title `Sales Order`; number `id.slice(0, 8).toUpperCase()`; date `created_at`; party label `Bill to / dealer`, name `related.dealerName ?? "—"`; meta `Status`, `Requested delivery`, `Dispatch date`; lines from `order_items`; total `Rs. ` + `total_amount`; notes `tracking_note`; filename `sales-order-<number>.pdf`.
- Invoice: title `Tax Invoice`; number `invoice_number`; date `invoice_date`; party label `Bill to`, name `related.dealerName ?? "Dealer not recorded"`; meta `Order: <order_id>` and `Invoice ID: <id>`; lines from `related.order?.order_items` when present, otherwise `[]` (renderer shows `No linked order lines`); `taxable` `Rs. ` + `taxable_amount`, `gst` `Rs. ` + `gst_amount`, `total` `Rs. ` + `total_amount`; filename `invoice-<invoice_number>.pdf`.
- Credit note: title `Credit Note` when `note_type !== "debit"`, otherwise `Debit Note`; number `note_number`; date `created_at`; party label `Bill to`, name `related.dealerName ?? "Dealer not recorded"`; meta `Note type: <note_type>`, `Invoice: <invoice_id ?? "—">`; no lines; `taxable` = `Rs. ` + `amount`, `gst` = `Rs. ` + `gst_amount`, total `Rs. ` + `total_amount`; notes = `reason`; filename `credit-note-<note_number>.pdf` or `debit-note-<note_number>.pdf` for debit.
- Access: allowed roles per type match the HTML pages — purchase order: admin, inventory_manager, production_manager, finance; sales order: admin, sales_rep, sales_manager, sales_director, logistics, finance, dealer; invoice: admin, finance, dealer; credit note: admin, finance. A dealer may only view rows whose `dealer_id` equals `profile.dealer_id` for sales orders and invoices; a missing `dealer_id` denies a dealer.

- [ ] **Step 1: Write failing mapper tests**

Append to `web/scripts/document-check.mts` these named tests, each asserting the pinned values above from representative fake rows:
`purchase order maps supplier, lines and totals`, `sales order maps dealer and lines`, `invoice with linked order includes its lines`, `invoice without linked order reports no lines and no dealer name`, `credit note reads dealer name and renders reason`, `debit note is titled and named as a debit note`.

- [ ] **Step 2: Run to verify failure**

Run: `npx tsx scripts/document-check.mts`
Expected: FAIL on missing `../src/lib/document-model`.

- [ ] **Step 3: Implement `web/src/lib/document-model.ts`**

Export the three types and `buildDocument` with the signature above. Pure function: no DB calls, no `await`, no React. Keep the mapping rules from the Interfaces block; use `formatDate`/`formatNumber`/`statusLabel` from `web/src/lib/format.ts`.

- [ ] **Step 4: Implement `web/src/lib/document-access.ts`**

Export `canViewDocument` with the signature above and the role/dealer rules from the Interfaces block. Delegate role membership to `admitsRole` from `web/src/lib/auth.ts`.

- [ ] **Step 5: Add failing access tests and verify**

Append tests `dealer denied for credit notes`, `dealer denied another dealer's sales order`, `dealer allowed own invoice`, `sales_rep denied purchase orders`. Run `npx tsx scripts/document-check.mts`; expected FAIL before Step 4, PASS after.

- [ ] **Step 6: Run the whole check**

Run: `npx tsx scripts/document-check.mts`
Expected: PASS with all company, mapper and access tests.

- [ ] **Step 7: Commit**

```bash
git add web/src/lib/document-model.ts web/src/lib/document-access.ts web/scripts/document-check.mts
git commit -m "feat: add business document mapper and PDF access rules"
```

---

### Task 3: Shared PDF document template

**Files:**
- Create: `web/src/components/document-pdf.tsx`
- Modify: `web/scripts/document-check.mts`
- Test: `web/scripts/document-check.mts`

**Interfaces:**
- Consumes: `COMPANY` from `web/src/lib/company.ts`; `BusinessDocument` from `web/src/lib/document-model.ts`.
- Produces: `export function DocumentPdf({ document }: { document: BusinessDocument }): React.ReactElement` and `export async function renderDocumentPdf(document: BusinessDocument): Promise<Buffer>`.

Template rules: A4 with 40pt padding; letterhead row with a 28pt square `Q` mark using `COMPANY.markBackground`/`markColor`, company name and tagline on the left, `document.title`, `No. <number>`, `Date: <date>` right-aligned, and a 2pt bottom rule; company contact line with `GSTIN · Phone · Email`; party block with `document.partyLabel`, `partyName` and `partyDetail`; meta lines from `document.meta`; a table with fixed column widths (`#`, description, SKU, qty, unit price, amount) from `document.lines`, or a single row reading `No line items recorded.` when empty; totals block showing taxable/GST only when non-null and always showing total; notes block when `notes` is non-null; two signature lines (`Prepared by`, `Authorized signature`); footer `This is a computer-generated document. QSA Industries · Poultry feed manufacturing ERP.` Use `fontFamily="Helvetica"` throughout and keep every amount string as already formatted by the mapper.

- [ ] **Step 1: Verify the renderer's installed API**

Read the installed `@react-pdf/renderer` package entry points/type declarations under `web/node_modules/@react-pdf/renderer/` and confirm the exact `Document`/`Page`/`View`/`Text` imports and the buffer-render function name (`renderToBuffer` or equivalent). Record the confirmed import line in the task notes; do not assume an API from memory.

- [ ] **Step 2: Write the failing render test**

Append test `rendered bytes are a real PDF` to `web/scripts/document-check.mts`: build a sample `BusinessDocument` for an invoice with two lines, call `await renderDocumentPdf(sample)`, assert `Buffer.isBuffer(pdf)`, `pdf.subarray(0, 5).toString() === "%PDF-"`, and `pdf.length > 1000`.

- [ ] **Step 3: Run to verify failure**

Run: `npx tsx scripts/document-check.mts`
Expected: FAIL on missing `../src/components/document-pdf`.

- [ ] **Step 4: Implement the template and renderer**

Create `web/src/components/document-pdf.tsx` with `DocumentPdf` and `renderDocumentPdf` as specified. No `"use client"` directive. Keep the template in one file with small internal style objects; do not split into four document-specific components.

- [ ] **Step 5: Run the check**

Run: `npx tsx scripts/document-check.mts`
Expected: PASS, including the `%PDF-` assertion.

- [ ] **Step 6: Commit**

```bash
git add web/src/components/document-pdf.tsx web/scripts/document-check.mts
git commit -m "feat: add shared QSA letterhead PDF template"
```

---

### Task 4: Authenticated PDF route

**Files:**
- Create: `web/src/app/api/documents/[type]/[id]/route.ts`
- Modify: `web/scripts/document-check.mts`
- Create: `temp/verify_document_pdf.py`
- Test: `temp/verify_document_pdf.py`, `web/scripts/document-check.mts`

**Interfaces:**
- Consumes: `getPurchaseOrders`, `getOrders`, `getInvoices` from `web/src/lib/data.ts`; `query` from `web/src/lib/db.ts`; `getProfile`, `admitsRole` from `web/src/lib/auth.ts`; `canViewDocument` from Task 2; `buildDocument` from Task 2; `renderDocumentPdf` from Task 3.
- Produces: `GET /api/documents/[type]/[id]` returning `application/pdf`; `?download=1` sets `Content-Disposition: attachment; filename="<document.filename>"`, all other requests set `inline; filename="<document.filename>"`. Invalid `type` → `404`.

Route behaviour: `export const runtime = "nodejs"`. Parse `ctx.params` as a promise (`{ params }: { params: Promise<{ type: string; id: string }> }`), per `web/node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`. Call `getProfile()`; no profile → `401` JSON. Reject a type outside the four values → `404`. Load the row with the existing data helpers; credit notes use `SELECT cn.*, d.name AS dealer_name FROM credit_notes cn LEFT JOIN dealers d ON d.id = cn.dealer_id WHERE cn.id = ?`. Pass `dealer_name` as `related.dealerName`. For invoices, look up `order_id` with `getOrders()` and pass it as `related.order`; for sales orders and purchase orders, pass no `related` (their rows already carry names/lines). Apply `canViewDocument`; false → `404`. Render with `renderDocumentPdf` and return the buffer using a standard `Response`/`NextResponse` with `Content-Type: application/pdf`, `Cache-Control: no-store`, and the disposition header. Sanitise `document.filename` by stripping everything except `[A-Za-z0-9._-]` before putting it in the header.

- [ ] **Step 1: Write failing HTTP check**

Create `temp/verify_document_pdf.py` using Python Playwright's `APIRequestContext` against the running dev server at `http://localhost:3000`. It must log in through `POST /api/auth/login` with `admin@qsa-demo.in` / `Qsa@Demo2026` to obtain the session cookie, then assert:
`unauthenticated request returns 401` (no cookie),
`unknown document id returns 404`,
`view response is an inline PDF` (status 200, `content-type` contains `application/pdf`, `content-disposition` contains `inline`, body starts with `%PDF-`),
`download response is an attachment` (contains `attachment` and a `.pdf` filename).
Discover real IDs by reading `/api/credit-notes`, `/api/purchasing` (or the page data), `/api/orders` and `/api/invoices` available in the app; if an endpoint has no rows, skip that type with a printed `SKIP` line rather than failing.

- [ ] **Step 2: Run it to verify failure**

Run: `python temp/verify_document_pdf.py`
Expected: FAIL with 404 for the document URL (route does not exist yet).

- [ ] **Step 3: Implement the route**

Create `web/src/app/api/documents/[type]/[id]/route.ts` following the behaviour above. Return the PDF buffer directly as the response body; do not wrap it in JSON.

- [ ] **Step 4: Add filename and debit-note header tests**

Append to `temp/verify_document_pdf.py`: `download filename is sanitised` (no `/`, `\`, `"` or spaces in the filename header value) and `debit note filename says debit-note` (only when a debit note row exists; otherwise print `SKIP`). Run `python temp/verify_document_pdf.py`; expected PASS with any unavailable types printed as SKIP.

- [ ] **Step 5: Typecheck and lint**

Run from `web/`: `npm run typecheck && npm run lint`
Expected: no errors. Fix any errors caused by the new route before committing.

- [ ] **Step 6: Commit**

```bash
git add "web/src/app/api/documents/[type]/[id]/route.ts" web/scripts/document-check.mts temp/verify_document_pdf.py
git commit -m "feat: serve authenticated QSA document PDFs for view and download"
```

---

### Task 5: Visible links in every register and documentation

**Files:**
- Modify: `web/src/components/purchasing-lists.tsx`
- Modify: `web/src/app/sales/orders/page.tsx`
- Modify: `web/src/app/dealer/orders/page.tsx`
- Modify: `web/src/app/internal/orders/page.tsx`
- Modify: `web/src/app/internal/finance/page.tsx`
- Modify: `web/src/app/internal/credit-notes/page.tsx`
- Modify: `web/src/app/internal/purchasing/[id]/page.tsx`
- Modify: `web/src/app/sales/orders/[id]/page.tsx`
- Modify: `web/src/app/internal/finance/invoices/[id]/page.tsx`
- Modify: `README.md`
- Test: `temp/verify_document_pdf.py`

Link rules: for each row/card add two small links labelled exactly `View PDF` and `Download PDF` pointing to `/api/documents/<type>/<id>` and `/api/documents/<type>/<id>?download=1`, with `target="_blank"` and `rel="noopener noreferrer"` on View PDF. Types: purchase orders `purchase-order`, sales orders `sales-order`, invoices `invoice`, credit notes `credit-note`. On the three existing document detail pages, replace the single `PrintButton` with the same pair of links; keep the `← Back` link and the HTML document unchanged. Do not change the `PrintButton` component itself — it is still used elsewhere.

- [ ] **Step 1: Write failing UI check**

Append to `temp/verify_document_pdf.py` a test `each register row exposes view and download links`: after logging in, visit `/internal/purchasing`, `/sales/orders`, `/dealer/orders`, `/internal/orders`, `/internal/finance`, `/internal/credit-notes`, and the three document detail pages; assert each page that has at least one row/card contains both `View PDF` and `Download PDF` text, and that every `a[href^="/api/documents/"]` URL starts with one of the four allowed type prefixes.

- [ ] **Step 2: Run it to verify failure**

Run: `python temp/verify_document_pdf.py`
Expected: FAIL on the first register with no links.

- [ ] **Step 3: Add links to the four registers**

Apply the Link rules to `purchasing-lists.tsx`, `sales/orders/page.tsx`, `dealer/orders/page.tsx`, `internal/orders/page.tsx`, `internal/finance/page.tsx` and `internal/credit-notes/page.tsx`. Use `next/link` where the file already imports it; plain `<a>` is acceptable in files that do not.

- [ ] **Step 4: Replace the detail-page print button**

In the three `[id]` document pages, import nothing new, remove only the `<PrintButton ... />` element from the control bar, and put the two links in its place. Keep `PrintButton` available in the repo.

- [ ] **Step 5: Update README**

Replace the `Print / PDF is the browser's own print dialog...` bullet at `README.md:641-642` with a short note: business documents now have a generated PDF at `/api/documents/[type]/[id]`, with `?download=1` for attachment; reports still print through the browser dialog. State that the letterhead values are centralised in `web/src/lib/company.ts`.

- [ ] **Step 6: Run full checks**

Run from repo root: `python temp/verify_document_pdf.py`
Run from `web/`: `npx tsx scripts/document-check.mts && npm run typecheck && npm run lint`
Expected: all PASS.

- [ ] **Step 7: Verify in a real browser**

Open `http://localhost:3000/login` in Playwright, log in with the demo credentials, open one register, click `View PDF`, and confirm the browser displays a PDF with the QSA letterhead. Then click one `Download PDF` link and confirm a `.pdf` file is offered. Screenshot the opened PDF and the register for the handoff note.

- [ ] **Step 8: Commit**

```bash
git add web/src/components/purchasing-lists.tsx web/src/app/sales/orders/page.tsx web/src/app/dealer/orders/page.tsx web/src/app/internal/orders/page.tsx web/src/app/internal/finance/page.tsx web/src/app/internal/credit-notes/page.tsx "web/src/app/internal/purchasing/[id]/page.tsx" "web/src/app/sales/orders/[id]/page.tsx" "web/src/app/internal/finance/invoices/[id]/page.tsx" README.md
git commit -m "feat: expose PDF view and download links across document registers"
```
