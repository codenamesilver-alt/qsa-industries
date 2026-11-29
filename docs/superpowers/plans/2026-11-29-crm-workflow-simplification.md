# CRM Workflow Simplification (First Pass) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reframe the in-scope CRM screens into a guided `create/select → review → finish` sequence with plain outcome labels and one primary action per step, without changing routes, roles, APIs, data, or business rules.

**Architecture:** UI and information-architecture changes only, inside the existing App Router pages and components. Each pass reorders, relabels and regroups what is already rendered; uncommon and risky actions move into one small shared `<details>`-based `MoreOptions` disclosure. No new route, no backend endpoint, no change to any `fetch` call, query key, payload key, status transition, or report calculation.

**Tech Stack:** Next.js 16.4.6 / React 19.2.8 App Router, TypeScript, existing `PortalShell` / `DataPanel` / `MetricCard` / `CollapsiblePanel` / `PanelStack` / `RecordPicker` / `EmptyState` primitives and the glass-button classes in `web/src/app/globals.css`. ESLint 9 (`npm run lint` is bare `eslint`), `npm run typecheck` (`tsc --noEmit`), `npm run build` (`next build --webpack`).

**Spec:** `docs/superpowers/specs/2026-11-29-crm-workflow-simplification-design.md` (owner-approved; the header still reads "Draft" but approval was given afterwards). Read the spec alongside this plan.

This stays one plan (rather than one per screen) because all passes share the `MoreOptions` primitive and a single no-API-change proof, and the owner approved one first pass with a shared final verification gate.

## Global Constraints

- Next.js 16.4.6 / React 19.2.8 app in `web/`, App Router and TypeScript. `web/AGENTS.md` requires reading the relevant guide under `node_modules/next/dist/docs/` before writing code. The implementation plan must include that read step for route/page/component changes.
- Read these four guides before writing any code (Task 1, Step 1):
  - `web/node_modules/next/dist/docs/01-app/02-guides/forms.md`
  - `web/node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-client.md`
  - `web/node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md`
  - `web/node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md`
- Reuse existing primitives where they fit: `PortalShell`, `DataPanel`, `MetricCard`, `CollapsiblePanel`, `PanelStack`, `RecordPicker`, `RecordFilter`, `EmptyState`, `PdfHelp`, and the shared off-white glass button classes in `web/src/app/globals.css`.
- No new routes or page moves. Existing deep links must keep working. Keep `/internal/production`, `/internal/quality`, `/sales/reports`, `/sales/orders`, `/internal/orders`, `/internal/purchasing`, `/internal/finance`, `/internal/modules`, `/internal/modules/[slug]` and their current role access exactly as-is.
- Do not add Production to the `qc_staff` menu. `/internal/quality` is the canonical QC surface for `qc_staff`; keep the contextual QC shortcut on the Production page.
- No backend, SQL, schema, RPC, API payload or authentication changes. No new status values and no change to which role may approve, reject, dispatch, receive, invoice or edit.
- Database-backed role scoping remains authoritative. UI gating may only mirror existing rules; it must not invent or widen them. Do not render an active-looking button for an action the current role cannot perform.
- Every existing action stays reachable. Advanced, destructive or rare actions may move under `MoreOptions`, never be deleted or left without an obvious way to reach them. The primary action and all required fields stay visible.
- Do not change `web/src/lib/report-range.ts`, `web/src/lib/modules-config.ts`, or the meaning of any existing figure (including Outstanding, which is a current balance, not a range-bounded total).
- There is a large amount of pre-existing uncommitted work, including the completed payslip project and portal-wide styling. Preserve it. Do not stage, commit or push anything as part of this work.
- Full-repo lint is already red from unrelated files. Verify with scoped ESLint on touched files plus `npm run typecheck` and `npm run build`.
- Verification browser base URL: `http://localhost:3000`. Demo accounts: admin `admin@qsa-demo.in` / `Qsa@Demo2026`; finance `finance@qsa-demo.in` / `Qsa@Demo2026`.

## Review Focus

These are the inputs and failure modes the spec implies but that a normal "it looks calmer" check will not catch. Each line is pinned to a step that exercises it.

1. **Read-only roles must never see an active-looking primary button.** A non-write role on a screen we relabel (especially `/internal/purchasing` and `/internal/finance`) must see a plain explanation of who can act, not a visible "Create purchase order", "Receive delivery" or "Record payment" button. Pinned in Task 4, Step 4 (purchasing role check) and Task 5, Step 5 (finance role check).
2. **`MoreOptions` must not swallow a required field or the primary action.** Product, output quantity, raw materials and "Record production run" stay visible; only run date, shift and deferred QC notes may move into a compact/collapsed area. Pinned in Task 2, Step 2 (DOM check of the run form) and Task 6, Step 3 (required `Add [item]` fields visible).
3. **No API request body or URL may change.** Wrapping fields in client state or renaming an input must not change any `fetch(` endpoint, `/api/...` string, or `JSON.stringify` payload key. Pinned by the before/after HTTP baseline in Task 1, Step 2 and Task 7, Step 4, plus the browser network checks in Task 2, Step 6 and Task 6, Step 4.
4. **Invalid report ranges still warn, and preset links must keep the same query semantics.** An invalid `from > to` range shows the existing warning rather than being silently repaired; "This month / Last month / All time" presets produce the same query keys as the free-form form; Outstanding remains labelled as a current balance. Pinned in Task 3, Steps 2–3 and 5.
5. **No capability may disappear just because its panel was reordered or collapsed.** Override, escalate, director approve, reject, dispatch notes, the Tally CSV link, every PDF link, expense heads/totals, and the contextual QC shortcut must all still be present and reachable. Pinned by the action inventory in Task 4, Step 5 and the full-route browser sweep in Task 7, Step 5.

## File Structure

| File | Responsibility in this pass |
| --- | --- |
| `web/src/components/more-options.tsx` | New. Tiny server-compatible `<details>` disclosure used by every pass for uncommon/risky actions and optional fields. |
| `web/src/app/internal/production/page.tsx` | Numbered three-step framing around existing run form, yield table and QC shortcut. |
| `web/src/components/production-run-form.tsx` | Field grouping: main fields, compact "Run details" row, defer QC notes until Failed. |
| `web/src/components/production-qc-actions.tsx` | Single refactor of the shared verdict flow; editable-run filter and API call unchanged. |
| `web/src/app/internal/quality/page.tsx` | Three-step framing of the canonical QC queue; role access unchanged. |
| `web/src/app/sales/reports/page.tsx` | "Read this report" line and plain section explanations; figures untouched. |
| `web/src/components/report-controls.tsx` | Obvious preset links alongside the unchanged GET date form and export control. |
| `web/src/app/sales/orders/page.tsx` | "Create an order" grouping and plain descriptions of normal/proxy/manual entry. |
| `web/src/components/order-actions.tsx` | Ordinary next action primary; context-specific rows under `MoreOptions`; same POST body. |
| `web/src/app/internal/orders/page.tsx` | Approved-queue → dispatched-history framing; "Mark dispatched" primary, PDF links secondary. |
| `web/src/app/internal/purchasing/page.tsx` | Four-step panel flow with "Receive delivery" open by default; role gating unchanged. |
| `web/src/app/internal/finance/page.tsx` | Four plain headings and reordered panels; links and role text unchanged. |
| `web/src/app/internal/modules/page.tsx` | Category cards with "Open [module]" primary action and optional title search. |
| `web/src/app/internal/modules/[slug]/page.tsx` | "Add [item]" form first, list below, honest empty state. |
| `web/src/components/quick-create-form.tsx` | Plain labels/help text, Active/Inactive choice, optional fields collapsed only if payload is identical. |
| `temp/crm-http-baseline-before.txt`, `temp/crm-http-baseline-after.txt` | Verification artifacts proving no HTTP call string changed. Not application code. |

Files deliberately **not** edited: `web/src/lib/report-range.ts`, `web/src/lib/modules-config.ts`, every API route, every database helper, every status-transition function.

---

### Task 1: Guides, shared `MoreOptions` primitive, and HTTP baseline

**Files:**
- Reference (read, do not edit): the four guide docs listed in Global Constraints.
- Reference (read, do not edit): `web/src/app/globals.css`, `web/src/components/data-panel.tsx`, `web/src/components/panel-stack.tsx`.
- Create: `web/src/components/more-options.tsx`
- Artifact: `temp/crm-http-baseline-before.txt`

**Interfaces:**
- Consumes: existing glass button classes from `web/src/app/globals.css`.
- Produces: `MoreOptions({ children, label? }: { children: React.ReactNode; label?: string })` — a native `<details>` disclosure with default summary text `More options`, no `"use client"` directive needed. Later tasks import it as `MoreOptions` from the components folder.
- Produces: the baseline file used by Task 7, Step 4.

- [ ] **Step 1: Read the four required Next.js guides**

  Read, from `web/` (relative to `web/AGENTS.md`):
  - `node_modules/next/dist/docs/01-app/02-guides/forms.md`
  - `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-client.md`
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md`
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md`

  Record the constraints that affect this pass: when a `"use client"` directive is required; how a form submits without a client component; that dynamic route `params` is a `Promise` in this version (relevant to `/internal/modules/[slug]`); and the valid `page.tsx` export shape. No code is written until this step is done. Every later task that edits a route, page or component starts by confirming this step was completed.

- [ ] **Step 2: Capture the pre-change HTTP baseline**

  Run from the repo root:

  ```powershell
  $files = (Get-ChildItem web/src -Recurse -Include *.ts,*.tsx).FullName
  Select-String -Path $files -Pattern 'fetch\(|/api/|JSON\.stringify' -Context 0,6 |
    ForEach-Object { $_.Context.PostContext; $_.Line } |
    Sort-Object |
    Set-Content temp/crm-http-baseline-before.txt
  ```

  Expected: the file exists and contains the `fetch(`, `/api/...` and `JSON.stringify` lines (with following context) from the CRM client components. This is the stable, line-number-free signature Task 7 compares against; line shifts from UI edits must not produce a diff.

- [ ] **Step 3: Create `MoreOptions` in `web/src/components/more-options.tsx`**

  Export `MoreOptions` with the signature in Interfaces. Body is a native `<details>` element: a `<summary>` rendering `label ?? "More options"`, then the children in a wrapper that accepts the existing glass-class styling. No client state, no props beyond those listed, no new design tokens.

- [ ] **Step 4: Verify the shared primitive**

  Run from `web/`: `npx eslint src/components/more-options.tsx` then `npm run typecheck`.
  Expected: no ESLint output for the new file; typecheck exits 0. Confirm `git diff --cached` is still empty.

---

### Task 2: Production and Quality

**Files:**
- Modify: `web/src/app/internal/production/page.tsx`
- Modify: `web/src/components/production-run-form.tsx`
- Modify: `web/src/components/production-qc-actions.tsx`
- Modify: `web/src/app/internal/quality/page.tsx`

**Interfaces:**
- Consumes: `MoreOptions` from Task 1; unchanged `ProductionQcActions({ runs, currentUserId, role }: { runs: ProductionRunRow[]; currentUserId: string; role: string })` props; unchanged `ProductionRunForm({ products, rawMaterials })` props.
- Produces: the same shared `ProductionQcActions` used by both pages, and the same `ProductionRunForm` used by Production. No new props, endpoints, payload keys, or status values.

- [ ] **Step 1: Frame the Production page as three steps**

  In `web/src/app/internal/production/page.tsx`, add a visible numbered sequence with exactly these labels and a one-line purpose each: `1 Record the run`, `2 Check the yield`, `3 Record the QC verdict`. Place the existing `ProductionRunForm`, yield table and contextual QC shortcut under the matching step. Keep every section, metric and link; only add headings/descriptions and reorder. Role access stays `admin` and `production_manager`.

- [ ] **Step 2: Regroup `ProductionRunForm` fields without changing submission**

  In `web/src/components/production-run-form.tsx`: keep product, output quantity and repeatable raw-material rows in the main area; move run date and shift into a compact "Run details" row; keep QC status defaulting to `pending`; defer QC notes until the selected status is `Failed`; keep `Record production run` as the single primary submit button. Any uncommon control moves into `MoreOptions`. Do not change field names, submitted values, the default values, or the request. DOM check: product, quantity, materials and the submit button are outside the collapsed area.

- [ ] **Step 3: Refactor the shared `ProductionQcActions` once**

  In `web/src/components/production-qc-actions.tsx`: title the flow `Record QC verdict`; make `Pass` and `Fail` the clear outcome buttons; require notes only for `Fail`; when a run already has a verdict, render a read-only explanation of why it cannot be changed instead of active buttons. Move uncommon controls into `MoreOptions`, keeping destructive actions visually distinct. Preserve exactly the editable-run filter `role === "admin" || role === "qc_staff"` otherwise `run.created_by === currentUserId`, pending-first ordering, and the existing `fetch` endpoint and body keys. Do not change the component's props.

- [ ] **Step 4: Frame the Quality page**

  In `web/src/app/internal/quality/page.tsx`, add the sequence `1 Pick a pending run`, `2 Decide pass or fail`, `3 Review the queue`, each with a one-line purpose. Pending runs come first; keep quality metrics, the run queue and materials in scope. Role access stays `admin`, `qc_staff`, `production_manager`. Do not add a Production menu link for `qc_staff`.

- [ ] **Step 5: Add honest empty and read-only states**

  Production with no sellable product: tell the user to add a sellable product first. QC with no pending editable run: say there is nothing waiting and name who records runs. After a verdict: state that the run is read-only because a verdict is final. Use `EmptyState` where it fits; no active-looking button in any of these states.

- [ ] **Step 6: Verify Production + QC**

  Run from `web/`: `npx eslint` on the four touched files, then `npm run typecheck`. Expected: clean scoped lint, typecheck exits 0. In a browser at `http://localhost:3000` as admin: record a run, then record a Pass and a Fail verdict on `/internal/quality`; confirm the network request URLs and bodies match Task 1's baseline and that a second verdict attempt shows the read-only state. Check as `qc_staff` if a test account exists; otherwise confirm by code review that the shared filter is byte-for-byte unchanged.

---

### Task 3: Reporting

**Files:**
- Modify: `web/src/app/sales/reports/page.tsx`
- Modify: `web/src/components/report-controls.tsx`
- Do not edit: `web/src/lib/report-range.ts`

**Interfaces:**
- Consumes: unchanged `ReportControls({ downloadHref, range }: { downloadHref: string; range: ReportRange })`; unchanged `reportRangeQuery`, `parseReportRange`, `describeReportRange` and `reportExportHref`.
- Produces: same GET form, same query keys, same export href, same figures. No new range state.

- [ ] **Step 1: Add the plain-language "Read this report" line**

  In `web/src/app/sales/reports/page.tsx`, insert one short line above the metrics explaining the three headline numbers in ordinary words: what was sold, what is still pending, and what is currently unpaid. Do not rename or recompute any metric.

- [ ] **Step 2: Make date presets obvious in `ReportControls`**

  Add `This month`, `Last month` and `All time` as preset links beside the existing date inputs. Each preset must set the same query-string keys the free-form form already uses; keep the form a plain GET form, keep free-form From/To available, and keep the export/download control unchanged. Do not add client-side range state and do not touch `web/src/lib/report-range.ts`.

- [ ] **Step 3: Preserve the range warning and the Outstanding note**

  Keep the existing invalid-range warning behaviour and the note that Outstanding is a current balance rather than a period total. Check: an invalid `from > to` query shows the warning rather than silently repairing it; the Outstanding note remains adjacent to that figure.

- [ ] **Step 4: Improve section explanations only**

  Tighten the titles and add one-line explanations to the trend chart, region/rep bars, split bar and dealer book table. Do not collapse, remove or recompute any chart or table in this pass.

- [ ] **Step 5: Verify Reporting**

  Run from `web/`: `npx eslint` on the two touched files, then `npm run typecheck`. Expected: clean scoped lint, typecheck exits 0. In the browser: load a valid range and an invalid range, confirm the warning, click each preset and confirm the URL query keys match the free-form form, and confirm the export still downloads. Confirm `web/src/lib/report-range.ts` has no diff.

---

### Task 4: Sales orders, dispatch, and purchasing

**Files:**
- Modify: `web/src/app/sales/orders/page.tsx`
- Modify: `web/src/components/order-actions.tsx`
- Modify: `web/src/app/internal/orders/page.tsx`
- Modify: `web/src/app/internal/purchasing/page.tsx`

**Interfaces:**
- Consumes: `MoreOptions` from Task 1; unchanged `OrderActions({ orderId, status, role }: { orderId: string; status: string; role: UserRole })`; unchanged `RecordPicker` behaviour.
- Produces: the same `OrderActions` props, the same POST body keys to `/api/orders/{orderId}/actions`, and the same panel set on purchasing. No new props or endpoints.

- [ ] **Step 1: Group order creation and clarify status actions**

  In `web/src/app/sales/orders/page.tsx`, group the creation choices under `Create an order` with a plain description of normal entry versus proxy and manual entry; keep all three entry forms reachable. In `web/src/components/order-actions.tsx`, show the ordinary next action first as primary and move override/escalation/reject/dispatch-note actions into status-specific `MoreOptions` rows. Keep the single remark field but make its placeholder name the action that needs a remark. Do not change the endpoint string or any key in the POST body.

- [ ] **Step 2: Frame dispatch as queue → action → history**

  In `web/src/app/internal/orders/page.tsx`, add `1 Review approved orders`, `2 Mark dispatched`, `3 Check history` with one-line purposes. Keep approved orders as the queue and dispatched orders as history. Make `Mark dispatched` the single primary action on each ready order; keep View/Download PDF as secondary text links. Role access stays `admin` and `logistics`.

- [ ] **Step 3: Rename and reorder the purchasing panels**

  In `web/src/app/internal/purchasing/page.tsx`, present the existing panels as `1 Create purchase order`, `2 Receive delivery`, `3 Add supplier bill`, `4 Review orders`, using the exact outcome labels from the spec: `Raise purchase order` → `Create purchase order`, `Receive against purchase order` → `Receive delivery`, and the invoice panel renamed appropriately. Keep `Receive delivery` open by default, keep `RecordPicker` showing one order at a time, and keep write-role gating to `admin` and `inventory_manager` with every other allowed reader read-only.

- [ ] **Step 4: Add dispatch and purchasing empty/read-only states**

  No approved orders: say there is nothing waiting to be dispatched and name the approval step. Purchasing readers without write roles: state who can create, receive and invoice, and render no active-looking primary button for those actions.

- [ ] **Step 5: Verify orders, dispatch and purchasing**

  Run from `web/`: `npx eslint` on the four touched files, then `npm run typecheck`. Expected: clean scoped lint, typecheck exits 0. In the browser as admin: reach every pre-existing order action (including override, escalation, reject and dispatch notes) and each purchasing panel. As finance on `/internal/purchasing`: confirm the read-only explanation and no active primary action. Inventory the buttons/links on each page before and after the pass and confirm none were removed.

---

### Task 5: Finance

**Files:**
- Modify: `web/src/app/internal/finance/page.tsx`
- Do not edit: `web/src/components/finance-actions.tsx`, `web/src/components/manual-invoice-form.tsx`, `web/src/components/expense-actions.tsx`.

**Interfaces:**
- Consumes: existing panels and `PanelStack` / `RecordPicker` from the current page.
- Produces: the same panel set and links with new grouping and labels; no prop or payload changes.

- [ ] **Step 1: Group panels under four plain headings**

  In `web/src/app/internal/finance/page.tsx`, add exactly four headings: `Invoice and collect`, `Pay out`, `Watch credit`, `Settings`. Move the existing panels under the matching heading without removing any.

- [ ] **Step 2: Reorder and rename the first panels**

  Make `Create invoice` (`Manual invoice` → `Create invoice`) and `Invoices — record a payment` (`Invoice register` → `Invoices — record a payment`) the first two panels, followed by `Orders ready to invoice` (`Invoice queue` → `Orders ready to invoice`). Keep the normal work source next in the flow.

- [ ] **Step 3: Add one-line explanations to credit and pay-out panels**

  Under `Watch credit`, keep dealer account payments, ageing, payment register, dealer credit and exposure, each with a short line stating what question it answers. Under `Pay out`, keep expense entry, heads, register and totals, and state the append-only rule where a correction might be attempted. Keep `Settings` for finance settings.

- [ ] **Step 4: Preserve outputs and role text**

  Keep the Tally CSV link and every PDF link exactly as they are — outputs, not workflow steps. Preserve the existing text describing commercial edits versus admin-only rep reassignment.

- [ ] **Step 5: Verify Finance**

  Run from `web/`: `npx eslint src/app/internal/finance/page.tsx` then `npm run typecheck`. Expected: clean scoped lint, typecheck exits 0. In the browser as finance and as admin: confirm every panel and link is still present, the three renamed labels appear, and no active-looking button is shown for an action that role cannot perform.

---

### Task 6: Module hub

**Files:**
- Modify: `web/src/app/internal/modules/page.tsx`
- Modify: `web/src/app/internal/modules/[slug]/page.tsx`
- Modify: `web/src/components/quick-create-form.tsx`
- Do not edit: `web/src/lib/modules-config.ts`

**Interfaces:**
- Consumes: unchanged `MODULES` / `getModule` from `web/src/lib/modules-config.ts`; unchanged `QuickCreateForm({ endpoint, fields, title? })` field names and `endpoint` values.
- Produces: same create POST body keys and values, same table queries, same routes. No config-key renames.

- [ ] **Step 1: Improve the module hub cards**

  In `web/src/app/internal/modules/page.tsx`, keep category grouping. Make each card's primary action `Open [module]`; keep any creation entry as a secondary action only where the target page supports it. Add a simple search box over module titles if it can be done without changing routes or config; if it cannot, skip it and note why — this is optional. Role access stays `admin`.

- [ ] **Step 2: Put the add form first on a module page**

  In `web/src/app/internal/modules/[slug]/page.tsx`, show a clear `Add [item]` form first and the existing list below, or use a clearly labelled disclosure if putting the form first would bury the list. Add a short purpose line and an empty-list state that tells the user to add the first item. Keep `params` handled as a `Promise` per the guide read in Task 1.

- [ ] **Step 3: Improve `QuickCreateForm` labels without changing the payload**

  In `web/src/components/quick-create-form.tsx`, replace raw labels such as `Active (1/0)` with a plain Active/Inactive choice while still submitting the same `"1"` / `"0"` value, and improve help text in place. Move optional fields under `MoreOptions` only if the submitted body is identical. Required fields and the primary action stay visible. Do not change field `name` values, the `endpoint`, or any submitted value.

- [ ] **Step 4: Verify the module hub**

  Run from `web/`: `npx eslint` on the three touched files, then `npm run typecheck`. Expected: clean scoped lint, typecheck exits 0. In the browser as admin: open a module, add a record with Active toggled, and confirm the request body keys and values match the baseline from Task 1 and that the list still renders. Confirm `web/src/lib/modules-config.ts` has no diff.

---

### Task 7: Final scoped verification and browser pass

**Files:**
- Verification only. No application code is edited in this task.
- Artifact: `temp/crm-http-baseline-after.txt`

**Interfaces:**
- Consumes: baseline from Task 1, Step 2; touched-file list from Tasks 1–6.

- [ ] **Step 1: Scoped lint across every touched TS/TSX file**

  Run from `web/`, listing every file modified or created in Tasks 1–6:

  ```powershell
  npx eslint src/components/more-options.tsx src/components/quick-create-form.tsx src/components/order-actions.tsx src/components/production-qc-actions.tsx src/components/production-run-form.tsx src/components/report-controls.tsx src/app/internal/production/page.tsx src/app/internal/quality/page.tsx src/app/internal/orders/page.tsx src/app/internal/purchasing/page.tsx src/app/internal/finance/page.tsx src/app/internal/modules/page.tsx "src/app/internal/modules/[slug]/page.tsx" src/app/sales/orders/page.tsx src/app/sales/reports/page.tsx
  ```

  Expected: no output and exit 0. Full-repo lint is known red for unrelated reasons and is not a gate.

- [ ] **Step 2: Typecheck**

  Run from `web/`: `npm run typecheck`. Expected: exit 0.

- [ ] **Step 3: Build**

  Run from `web/`: `npm run build`. Expected: successful production build.

- [ ] **Step 4: Prove no API request body or URL changed**

  Re-run the Task 1, Step 2 command from the repo root, writing to `temp/crm-http-baseline-after.txt`, then compare:

  ```powershell
  git diff --no-index temp/crm-http-baseline-before.txt temp/crm-http-baseline-after.txt
  ```

  Expected: empty diff. Also review `git diff -- web/src/components/... web/src/app/...` to confirm no `fetch(` endpoint string or `JSON.stringify` payload key changed in any touched client component.

- [ ] **Step 5: Browser pass over every in-scope route**

  At `http://localhost:3000`, visit `/internal/production`, `/internal/quality`, `/sales/reports`, `/sales/orders`, `/internal/orders`, `/internal/purchasing`, `/internal/finance`, `/internal/modules` and a module detail page, as admin and finance. Confirm: each screen reads as a short sequence; primary actions are obvious; `MoreOptions` contents are reachable; empty and read-only states are honest; every action present before the pass is still reachable; role-only controls follow the same rules.

- [ ] **Step 6: Confirm the working tree was preserved**

  Run from the repo root: `git status --short` and `git diff --cached`. Expected: only the in-scope files edited by this plan plus the pre-existing uncommitted work; `git diff --cached` is empty, confirming no stage, commit or push occurred.
