# Design — CRM workflow simplification, first pass

Date: 2026-11-29
Status: Draft for builder check and owner approval

## Intent and why

The portal already has the required operations, but several screens ask a new user
to understand internal vocabulary and database state before they can act. Production
mixes run entry, yield reporting and a separate QC form on one page. Reporting opens
straight into charts. Orders and purchasing use system statuses and side actions
such as “override”, “escalate” and “director approve” without first making the normal
next step obvious. Finance is a long stack of equally weighted panels. The module hub
shows raw table names and form labels.

The owner wants these workflows simplified to industry-standard, first-day-user
clarity: anyone should be able to open a screen, see what stage they are at, know the
one normal next action, and find advanced actions only when they need them. This
first pass is a UI and information-architecture change only. It must not change the
routes, roles, APIs, database model, status transitions or business rules already in
place.

## Goals

- Turn each in-scope screen into a guided sequence: **create/select → review → finish**.
- Use plain, familiar labels: “Create purchase order”, “Receive delivery”, “Record
  payment”, “Approve order”, “Record QC verdict”, “Download report”.
- Show one primary action per step. Move uncommon or risky actions into a clearly
  labelled “More options” area without deleting or disabling them.
- Give every section a short purpose sentence and an honest empty or read-only state.
- Preserve all existing capabilities, role visibility, URLs and data.
- Reuse the current glass-menu/off-white button language already applied across the
  portal, so this pass feels like the same product rather than a redesign.

## Non-goals

- No new routes or page moves. Existing deep links must keep working.
- No backend, SQL, schema, RPC, API payload or authentication changes.
- No new status values and no change to which role may approve, reject, dispatch,
  receive, invoice or edit.
- No payroll/payslip work; that project is complete and out of scope here.
- No full redesign of the visual theme. The glass menu and off-white glass buttons
  are the established style and should be inherited.
- No removal of “power user” actions. They may be tucked away, never hidden without
  an obvious way to reach them.

## Anti-goals

- A screen that looks calmer only because controls were deleted.
- A wizard that forces a user through unrelated steps just to reach a common action.
- Generic labels that hide the real action, such as “Manage”, “Process” or “Submit”.
- Read-only roles seeing active-looking buttons that fail on click.
- A UI-only change that quietly changes what the API receives or what the database
  records.

## Constraints

- Next.js 16.4.6 / React 19.2.8 app in `web/`, App Router and TypeScript.
  `web/AGENTS.md` requires reading the relevant guide under
  `node_modules/next/dist/docs/` before writing code. The implementation plan must
  include that read step for route/page/component changes.
- Current UI primitives already exist and should be reused where they fit:
  `PortalShell`, `DataPanel`, `MetricCard`, `CollapsiblePanel`, `PanelStack`,
  `RecordPicker`, `RecordFilter`, `EmptyState`, `PdfHelp`, and the shared off-white
  glass button classes in `web/src/app/globals.css`.
- There is a large amount of pre-existing uncommitted work, including the completed
  payslip project and portal-wide styling. Preserve it. Do not stage, commit or push
  anything as part of this work.
- Full-repo lint is already red from unrelated files. Verification must include
  scoped checks on files touched by this pass, plus typecheck and build.
- Database-backed role scoping must remain authoritative. UI gating may only mirror
  existing rules; it must not invent or widen them.

## Current state that matters

- **Production** (`/internal/production`): available to admin and production_manager.
  Metrics, `ProductionRunForm`, yield table and `ProductionQcActions` are stacked on
  one page. The run form already defaults product, date, morning shift and pending
  QC; raw materials are repeatable rows. QC is final once passed or failed.
- **Quality** (`/internal/quality`): the canonical QC surface, available to admin,
  qc_staff and production_manager. It reuses `ProductionQcActions` and adds quality
  metrics, a run queue and materials in scope. qc_staff has no Production menu link,
  so this is the only page where that role can record a verdict. The shared component
  already lets admin and qc_staff see every run while production_manager sees only
  their own.
- **Reporting** (`/sales/reports`): role-scoped report functions, a GET-based date
  range form, metrics, trend chart, region/rep ranked bars, split bar, and dealer
  book table. Range errors are reported rather than silently repaired. Outstanding
  is intentionally a current balance, not range-bounded.
- **Sales orders** (`/sales/orders`): creation, proxy order, manual order, editing
  and status actions coexist. `OrderActions` exposes several status-dependent
  buttons from one shared remark box.
- **Dispatch** (`/internal/orders`): approved orders are listed with View/Download
  PDF links and a dispatch action; dispatched history is separate.
- **Purchasing** (`/internal/purchasing`): `PanelStack` already collapses “Raise”,
  “Receive”, “Invoice” and “Register”, with “Receive” open by default and a
  `RecordPicker` showing one order at a time. Write roles are admin and
  inventory_manager; other allowed readers are read-only.
- **Finance** (`/internal/finance`): many panels of equal visual weight: manual
  invoice, invoice register, invoice queue, dealer account payments, ageing, payment
  register, dealer credit, exposure, expense entry, heads, register, totals and
  settings. It already uses `PanelStack` and `RecordPicker`.
- **Module hub** (`/internal/modules` and `/internal/modules/[slug]`): cards grouped
  by category; the module page queries the configured table directly and renders
  `QuickCreateForm` with raw configuration labels such as “Active (1/0)”.

## Approaches considered

1. **Guided standard flows in the existing screens — chosen.** Keep routes and APIs,
   reorder and relabel the UI around the familiar lifecycle, make the common next
   action primary, and put uncommon actions behind explicit “More options”. This
   gives first-day clarity with low operational risk. The trade-off is that some
   screens will still carry advanced controls; they are tucked away rather than
   removed.
2. **New step-by-step wizard routes with new backend endpoints.** Cleanest mental
   model but violates the route/API/data-model preservation requirement and would
   create duplicate sources of truth. Rejected for this pass.
3. **Copy and styling only.** Cheapest, but would leave unclear ordering, ambiguous
   primary actions and raw labels in place. Rejected as too shallow for the request.
4. **Rebuild the workflows and normalize the data model first.** Potentially elegant
   long term, far too risky and slow for a pass whose purpose is to make the current
   system understandable. Rejected.

## Decisions

### General pattern

- Each in-scope page gets a visible **“Start here”** or numbered step sequence that
  matches the work: **1. Create/select → 2. Review → 3. Finish**.
- Each step has one primary button. Secondary, destructive or rarely used actions
  are grouped under **“More options”**, with destructive actions still visually
  distinct.
- Use outcome labels rather than system labels. Examples:
  - “Record production run” stays; “Update QC status” becomes “Record QC verdict”.
  - “Raise purchase order” becomes “Create purchase order”; “Receive against
    purchase order” becomes “Receive delivery”.
  - “Invoice register” becomes “Invoices — record a payment”.
  - “Manual invoice” becomes “Create invoice”; “Invoice queue” becomes “Orders ready
    to invoice”.
  - “Active (1/0)” becomes a plain Active/Inactive choice where possible.
- Empty states say what to do next, not merely that nothing exists.
- Read-only states say who can perform the action, and never render an active-looking
  button that the current role cannot use.
- Advanced fields may be collapsed behind **“More options”** or **“Advanced”**, but
  required fields and the primary action stay visible.

### Production and QC

- Keep `/internal/production` and `/internal/quality` as separate routes with their
  current role access. Do not add Production to the qc_staff menu, and do not remove
  the contextual QC shortcut from the Production page.
- On `/internal/production`, present the page as three steps: **1 Record the run**,
  **2 Check the yield**, **3 Record the QC verdict**.
- In the run form, keep product, output quantity and raw materials in the main area;
  move run date and shift into a compact “Run details” row; defer QC notes unless
  “Failed” is selected.
- Keep QC status defaulting to Pending. The user should normally record a run first,
  then move to the verdict step.
- On `/internal/quality`, make the standalone QC flow equally clear: **1 Pick a
  pending run**, **2 Decide pass or fail**, **3 Review the queue**. Pending runs come
  first, **Pass** and **Fail** are the clear outcomes, and notes are required only for
  Fail. Once a run has a verdict, explain that it is read-only and why.
- Simplify `ProductionQcActions` once. Both pages already use this shared component,
  so changing it there keeps the verdict experience consistent without splitting the
  flow into two implementations.
- Preserve the current editable-run filtering for admin, qc_staff and
  production_manager.

### Reporting

- Keep `/sales/reports`, the role-scoped report functions, query-string range, charts
  and workbook export.
- Add a short “Read this report” line above the metrics explaining the three headline
  numbers in ordinary language: what was sold, what is still pending, and what is
  currently unpaid.
- Keep the date control at the top but make presets obvious where they can be added
  without changing query semantics: This month, Last month and All time. Free-form
  From/To remains available.
- Keep the existing warning on an invalid range and the note that Outstanding is a
  current balance rather than a period total.
- Keep detailed charts and tables; improve section titles and one-line explanations
  before making any further collapse decisions.

### Orders and purchasing

- Keep `/sales/orders`, `/internal/orders` and `/internal/purchasing` as they are.
- In sales orders, group the creation choices under **“Create an order”** with a
  plain description of normal versus proxy/manual entry. In status actions, show the
  ordinary next action first and move override/escalation/reject/dispatch notes into
  context-specific rows. The same remark field may continue to serve actions that
  need it, but the placeholder must say which action needs a remark.
- In dispatch, keep approved orders as the queue and dispatched orders as history.
  Make **Mark dispatched** the single primary action on each ready order; keep PDF
  links as secondary text links.
- In purchasing, rename and reorder the existing panels as a four-step flow: **1
  Create purchase order → 2 Receive delivery → 3 Add supplier bill → 4 Review
  orders**. Keep “Receive delivery” open by default because it is the common task.
- Keep the existing `RecordPicker` behaviour for one open record at a time and the
  existing write-role gating.

### Finance

- Keep `/internal/finance` and all its panels.
- Group the panels under four plain headings: **Invoice and collect**, **Pay out**,
  **Watch credit**, and **Settings**.
- Make “Create invoice” and “Invoices — record a payment” the first two panels.
  Keep “Orders ready to invoice” next, because that is the normal source of work.
- Keep dealer account payments, ageing, payment register, dealer credit and exposure
  under “Watch credit”, with short explanations of what each answers.
- Keep expense entry, heads, register and totals under “Pay out”, with the append-only
  rule stated where a correction is attempted.
- Keep the Tally CSV link and all PDF links. They are outputs, not workflow steps.
- Preserve the current role text for commercial edits versus admin-only rep
  reassignment.

### Module hub

- Keep `/internal/modules` and `/internal/modules/[slug]` routes and the
  `modules-config.ts` table/column/field model.
- On the hub, keep category grouping but add a simple search box over module titles
  where straightforward; each card’s primary action is **“Open [module]”**, with any
  creation entry kept as a secondary action only if the target page supports it.
- On a module page, show a clear **“Add [item]”** form first and the existing list
  below it, or a clearly labelled disclosure if that order would bury the list.
- Improve `QuickCreateForm` labels and help text in-place; where a field is optional,
  collapse it under **“More options”** only if doing so does not alter the payload.
- Do not rename database tables, columns, endpoints or configuration keys.

## Builder latitude

The builder should decide the exact component composition, class names and smallest
set of files needed. Small local client wrappers are acceptable; large new design
systems are not. The builder may choose whether a section is a `CollapsiblePanel`,
a plain section with a numbered heading, or a `RecordPicker`, provided the primary
action stays obvious and no capability is lost.

The builder may settle wording, icon choice, spacing, whether a preset is a link or
button, and whether “More options” is a details element or a client disclosure.
Those choices do not change the plan materially.

The builder must not settle any change to routes, role checks, API shapes, database
access, status transitions or the meaning of existing figures. Those are fixed.

## Implementation shape

Implementation should proceed in small verifiable passes:

1. Shared plain-language primitives and labels, if local helpers are needed.
2. Production + QC.
3. Reporting.
4. Sales orders + dispatch + purchasing.
5. Finance.
6. Module hub.
7. Final scoped verification and browser pass.

Each pass should keep the app working on its own; no pass should require a later pass
to avoid broken links or missing actions.

## Verification

- Read the relevant Next.js guide under `web/node_modules/next/dist/docs/` before
  writing code, as required by `web/AGENTS.md`.
- Run typecheck and build after implementation.
- Run scoped lint on every TS/TSX file touched by this pass; full-repo lint is known
  to be red for unrelated reasons.
- Check in a browser at `http://localhost:3000`, using the existing demo accounts:
  - internal admin: `admin@qsa-demo.in` / `Qsa@Demo2026`
  - finance: `finance@qsa-demo.in` / `Qsa@Demo2026`
- Verify that no action present before the pass is unreachable afterwards, role-only
  controls still follow the same rules, and no API request body or URL changed.
- Confirm no stage/commit/push occurred and that unrelated uncommitted work remains
  untouched.

## Acceptance criteria

- A first-day user can open any in-scope screen and identify the normal next action
  without knowing internal status names.
- Every in-scope workflow reads as a short sequence rather than a flat list of equal
  controls.
- Required fields and primary actions are visible; optional or risky actions are
  clearly labelled and still reachable.
- Empty and read-only states tell the user what is true and what to do next.
- Routes, roles, APIs, data model, status transitions and report semantics are
  unchanged.
- Verification passes as described above.

## Owner decisions already made

- Chosen approach: **Guided standard flows in the existing screens**.
- First-pass scope: **Production + QC, Reporting, Orders + purchasing, Finance, and
  the module hub**.
- First pass is **UI and information architecture only**; no backend or data-model
  changes.

## Left to the builder

All detailed layout, component composition, exact wording, responsive behaviour,
and whether to introduce small local helper components. These may be decided without
returning to the owner so long as the decisions stay inside the constraints and
acceptance criteria above.
