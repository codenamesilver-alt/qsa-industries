# Design — full-featured Indian company salary slips

Date: 2026-11-28

## Intent and why

`/internal/payslips` currently shows only employee name, period, gross, deductions
and net for each row. The generate API deletes a run's slips and writes the literal
strings `Basic salary` and `Deductions` into `earnings_detail` /
`deductions_detail`. There is no earnings/deductions breakdown, no employer or
employee identity block, no statutory IDs, no attendance, no pay-date/place/sign-off
and no real PDF.

The user wants a proper, full-fledged salary slip for an Indian company, and wants
the page that creates or generates slips to produce that same full document. They
chose the **screen-first dashboard** layout and the **proposed build & generate
page** from the visual mockups, then chose **Approach A: store a full snapshot with
each slip**.

## Goals

- Replace the totals-only payslip list with a screen-first salary-slip dashboard:
  one card per slip with a prominent net-pay figure, earnings and deductions side
  by side, statutory/bank identity, attendance, amount in words, slip number and
  sign-off.
- Add a dedicated "Build & generate slips" page for a payroll run: choose
  employees, review and edit earnings/deductions, set pay date/place/signatory and
  fallback statutory IDs, then generate.
- Generate a complete slip snapshot per employee and render both screen and PDF
  from that snapshot, so later employee-master changes do not rewrite an old slip.
- Provide real PDF View and Download actions.
- Preserve current admin/finance access to the screens and the generate API.

## Non-goals

- No employee self-service portal and no public payslip link.
- No full payroll/tax engine: no Form 16, no investment declarations, no old-vs-new
  regime selection and no state-by-state professional-tax table.
- No use of `attendance` / `leave_requests` as a calculation source. The seeded rows
  are inconsistent; attendance on a slip is a placeholder input.
- No replacement of the seeded `payroll_components` / `salary_structures` records.
  They contain employee names and random amounts, not usable salary heads.
- No invented detail for the one pre-existing seeded slip.

## Anti-goals

- A slip that changes when an employee record changes later.
- A PDF that drops fields shown on screen, or a screen that cannot be exported.
- A generate action that deletes every slip in a run when only some employees were
  selected.

## Constraints

- Next.js 16.4.6 / React 19.2.8 app in `web/`, App Router and TypeScript. `web/AGENTS.md`
  requires reading `node_modules/next/dist/docs/` before writing code; relevant
  guides: route handlers, server/client components, pages and forms.
- Local database is MariaDB 10.11 (`qsa_erp`) through `web/src/lib/db.ts`; `mysql2`
  and `@react-pdf/renderer` 4.9.2 are already dependencies.
- Payslip screens use `requireProfile(["admin", "finance"])`; the generate API uses
  `getProfile` + `admitsRole`. `GET /api/payslips` currently checks only that a
  profile exists — that behavior is preserved for the read API.
- `payslips` columns: `id`, `payroll_run_id`, `employee_id`, `employee_name`,
  `period_name`, `gross`, `deductions`, `net`, `earnings_detail`, `deductions_detail`,
  `generated_at`. Seeded run `408f0c50-3bcb-4a2d-bebb-0dfccb8c26f6` has one line:
  Arjun Mehta, gross ₹50,000, deductions ₹5,000, net ₹45,000.
- Employee PAN/Aadhaar/bank fields exist but are NULL in the sample row; UAN, PF
  number and ESI number do not exist in the employee schema. `address` and
  `employment_type` are likewise not available on the inspected row.

## Approaches considered

1. **Store a full snapshot with each slip (chosen).** Add one `slip_data` column to
   `payslips`; the generate API writes the complete slip as JSON. Screen and PDF
   both read that snapshot. One small migration buys stability, auditability and
   the editable generate page.
2. **Derive everything at view time.** Join employees, attendance and salary
   structures on every load. No migration, but old slips mutate with master data
   and the editable template has nowhere to live.
3. **Normalized `payslip_lines` tables.** One row per head. Most queryable, but the
   largest migration and most code; disproportionate for this demo-scale app.

## Decisions

### Navigation

- `/internal/payslips` (optionally `?run_id=…`) is always the **screen-first
  dashboard**. Payroll run links keep pointing here.
- `/internal/payslips/build?run_id=…` is the new **build & generate editor**. The
  dashboard shows a "Build & generate slips" action linking to it; the editor has
  "← Back to Payroll" and "Back to slips".
- Submitting Generate redirects to `/internal/payslips?run_id=…` so the user lands
  on the generated dashboard, as the approved mockup promises.

### Access control

- Dashboard and build page: keep `requireProfile(["admin", "finance"])`.
- Generate API: keep the existing admin/finance role check.
- Read API: keep the current profile-only check (no behavior change).
- New PDF route: enforce admin/finance because it exposes the full statutory
  snapshot (PAN/Aadhaar/bank), matching the screen's guard.

### Data model

- Add `slip_data LONGTEXT NULL` to `payslips` via a small idempotent migration
  script under `web/scripts/`. MariaDB treats `JSON` as an alias, but `LONGTEXT`
  keeps the driver portable; the app parses it as JSON.
- `slip_data` is a versioned snapshot (`version: 1`) owned by a new shared
  `web/src/lib/payslip.ts` type:

```ts
type PayslipSnapshot = {
  version: 1;
  slipNumber: string;            // SLP-<YYYYMM>-<first 8 uppercase hex of slip UUID>
  period: string;                // e.g. "Nov 2026"
  payDate: string;               // YYYY-MM-DD
  place: string;
  signatory: string;
  employer: {
    name: string; tagline: string; gstin: string; pan: string; tan: string;
    pfCode: string; esiCode: string; address: string; phone: string; email: string;
  };
  employee: {
    id: string; name: string; department: string; designation: string;
    joiningDate: string;         // YYYY-MM-DD, or "—"
    employmentType: string; pan: string; aadhaarMasked: string; uan: string;
    pfNumber: string; esiNumber: string; address: string; bankName: string;
    bankAccountMasked: string; ifsc: string;
  };
  attendance: {
    workingDays: number; paidDays: number; paidLeave: number; lwp: number;
  };
  earnings: Array<{ label: string; amount: number }>;
  deductions: Array<{ label: string; amount: number }>;
  employerContributions: Array<{ label: string; amount: number }>;
  totals: { gross: number; deductions: number; net: number; netInWords: string };
};
```

- Employer values come from `web/src/lib/company.ts`; the extra statutory
  placeholders (`PAN AAAAQ1234F`, TAN, PF establishment code `MH123`, ESI code
  `510012345`, address) are constants in `payslip.ts`. GSTIN is included because
  the approved slip header shows it.
- Missing employee values are rendered as `"—"`. Aadhaar is masked as
  `XXXXXXXX1234` and bank account as `****1234`; PAN and IFSC are shown in full,
  matching the mockup.
- Money values are numbers in rupees with two decimals. `netInWords` spells whole
  rupees followed by "only" (e.g. "Forty five thousand only"), adding
  "and NN paise" only when paise are non-zero.
- `slipNumber` lives only in the snapshot (no new DB column) and is displayed in
  the dashboard card header and the PDF.
- Existing `earnings_detail` / `deductions_detail` stay untouched for legacy rows.
  For new inserts they are populated with serialized head strings, truncated to
  500 characters, for backward compatibility; `slip_data` is the UI source.
- A row with no `slip_data` is legacy: render its totals with a clear "Detailed slip
  not available — regenerate to create the full slip" notice and **hide** its View
  and Download PDF links.

### Shared template, defaults and business rules

- **Head scope (user decision):** one shared set of head labels for all selected
  employees; amounts are prefilled from each employee's own payroll line and are
  editable per employee on the build page.
- Earnings prefill from the line's gross: Basic 40%, HRA 20%, Dearness allowance
  10%, Conveyance 5%, Special allowance 25% (balancing head). These are editable
  conventions, not statutory law.
- Deductions prefill: EPF = 12% of Basic, ESI = 1.75% of gross only when gross is
  ₹21,000 or below, Professional tax = ₹200 (Maharashtra default), TDS = remainder.
- **Over-deduction rule (user decision):** allocate EPF, then ESI, then PT, then TDS,
  each capped to the remaining amount of the payroll line's existing deductions.
  If EPF + ESI alone exceed that budget, cap them in the same order. The sum always
  equals the existing deductions, no head is negative, and net pay is preserved.
- Employer contributions are informational only: EPF employer = 12% of Basic,
  ESI employer = 3.25% of gross when eligible; they are not employee deductions.
- **Attendance (user decision):** per-employee inputs prefilled with working days
  22, paid days 22, paid leave 0, LWP 0; editable before generating. No attendance
  table is read.
- Statutory IDs: use employee-record values when present; otherwise use run-level
  fallback defaults editable in "Slip defaults" (PAN, UAN, PF number, ESI number,
  bank name, account, IFSC, address, employment type). Missing values become `"—"`.
- Rounding: compute in integer paise with half-up rounding. Special allowance
  absorbs earnings rounding; TDS absorbs deduction rounding within the cap above.
  When finance edits heads, the sum of posted amounts is authoritative and the
  payroll line is updated to match.
- The server recomputes every total from posted rows; it never trusts client-sent
  totals. Labels must be non-empty and amounts finite and non-negative.

### Build page and API

- The editor has three sections, following the approved mockup:
  1. **Employees on this run** — checkbox per line with designation, editable
     attendance inputs and derived gross.
  2. **Earnings & deductions template** — shared head names with an editable amount
     grid for each selected employee, plus add/remove head actions.
  3. **Slip defaults** — pay date, place, signatory and fallback statutory IDs.
- A visible warning states that regeneration replaces slips **only for selected
  employees**; unselected employees' slips are left untouched.
- `POST /api/payslips/generate` accepts `payroll_run_id`, slip defaults and an
  `employees` array carrying each selected employee id, attendance and their head
  rows. It:
  1. checks admin/finance access;
  2. loads the run and its payroll lines;
  3. validates that every submitted employee belongs to the run and that all
     labels/amounts are valid, with at least one employee selected;
  4. wraps the mutation in a mysql2 transaction;
  5. deletes existing slips **only for selected employees**;
  6. inserts one full snapshot slip per selected employee with `slipNumber` and
     `generated_at`;
  7. updates the matching `payroll_lines` gross/deductions/net;
  8. recalculates `payroll_runs.total_amount` as `SUM(net)` over **all** payslips in
     the run (matching current behavior, so partial regeneration stays consistent)
     and sets status `processed`.

### Screen and PDF

- The dashboard keeps `/internal/payslips`, with `?run_id=…` filtering one run and
  no parameter showing slips in reverse `generated_at` order.
- Each full card shows: employer header/GSTIN, slip number, employee name/designation/
  department/joining date, PAN/UAN/PF/ESI/masked Aadhaar, masked bank/IFSC,
  attendance, side-by-side earnings and deductions, employer contributions,
  totals, amount in words, pay date, place and signatory.
- Each full slip has **View PDF** (`/api/payslips/[id]/pdf`) and **Download PDF**
  (`?download=1`) links; both bytes come from the same snapshot.
- The PDF uses a dedicated `@react-pdf/renderer` component in the style of
  `web/src/components/document-pdf.tsx`, with `runtime = "nodejs"`, admin/finance
  auth, a sanitized `Content-Disposition` filename and `Cache-Control: no-store`.
- Screen amounts use `₹`; PDF amounts use `Rs.` if the bundled Helvetica lacks the
  rupee glyph (builder to verify). No new font asset is introduced.
- A screen print stylesheet makes a single slip card print cleanly.
- `web/src/lib/payslip.ts` owns types, defaults, amount-in-words, formatting,
  masking and snapshot validation so screen, API and PDF cannot drift.

## Left to the builder

- Exact file names and component split inside `web/src/components`.
- Precise Tailwind and `@react-pdf` styling, provided every snapshot field is
  visible on both.
- Migration script ergonomics and whether to add a package script alias.
- Scratch-run test strategy: do not press Generate on the seeded run during
  exploration; create a scratch payroll run/line or back up and restore the seeded
  slip.

## Approval gate

This document is the design only. No product code is changed until the user
explicitly approves it; implementation planning follows approval.

## Verification expected

- `npm run typecheck`, `npm run lint` and `npm run build` in `web/`.
- Playwright check: log in as `admin@qsa-demo.in` (password `Qsa@Demo2026`), open
  `/internal/payslips?run_id=…`, and confirm every full-slip field on a generated
  snapshot.
- API check: generate against a scratch run, then verify `payslips.slip_data`,
  matching `payroll_lines` totals and `SUM(net)` run total.
- PDF check: View returns inline `application/pdf`; Download returns
  `attachment` with a safe filename.
- Confirm an untouched legacy slip still renders without crashing and without PDF
  links.
