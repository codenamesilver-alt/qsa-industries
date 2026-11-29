# Full-featured Indian Salary Slips Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the totals-only payslip page with a screen-first full salary-slip dashboard and a build-and-generate editor that stores complete, printable Indian-company slips.

**Architecture:** One pure domain module owns the snapshot shape, defaults, masking, amount-in-words and validation. A single `slip_data` JSON column on `payslips` stores the immutable snapshot; the generate API writes it inside a transaction, the dashboard and `@react-pdf` renderer read it, and a dedicated authenticated route serves View/Download PDF. Shared head labels with per-employee amounts, capped deductions and editable attendance are handled in the build form and re-checked server-side.

**Tech Stack:** Next.js 16.4.6, React 19.2.8, TypeScript, `@react-pdf/renderer` 4.9.2, mysql2, `tsx` check script, Python Playwright for HTTP/UI checks.

**Spec:** `docs/superpowers/specs/2026-11-28-full-salary-slip-design.md`

> **User override — read first:** Do **not** stage or commit any files. The "Commit"
> steps in the tasks below are informational only and must be skipped. Leave all
> changes unstaged so pre-existing uncommitted work stays untouched.

## Global Constraints

- `web/AGENTS.md` and `web/node_modules/next/AGENTS.md`: read the relevant guide under `web/node_modules/next/dist/docs/` before writing code. Route-handler, server/client-component, page and form guides have been read for this plan; re-read any other guide a task touches.
- Install no new runtime dependency. Existing: `@react-pdf/renderer@4.9.2`, `mysql2`, `next@^16.4.6`, `react@19.2.8`; dev tools include `tsx`, `typescript`, `eslint`, `zod@4.6.6` (dev only — do not import zod at runtime).
- Local DB is MariaDB 10.11, database `qsa_erp`, user `qsa_user` / `Qsa@Demo2026` through `web/src/lib/db.ts`. Use `LONGTEXT` for `slip_data`, not `JSON`.
- Payslip screens/generate/PDF roles are `admin` and `finance`; `GET /api/payslips` keeps its profile-only check. PDF route uses `export const runtime = "nodejs"` and returns JSON errors, never an HTML redirect.
- Company values are exactly those in `web/src/lib/company.ts` (`QSA Industries`, `Poultry feed manufacturer`, GSTIN `27AAAAA0000A1Z5`, phone `+91 00000 00000`, email `info@qsa-industries.in`, mark colours `#e3ece4` / `#58765d`). Extra employer placeholders are `PAN AAAAQ1234F`, TAN placeholder, PF establishment code `MH123`, ESI code `510012345` and a placeholder address.
- Screen amounts use `₹`; PDF amounts use `Rs. ` unless the bundled Helvetica is verified to render `₹`. No font asset is added.
- Money is rupees with two decimals; `netInWords` spells whole rupees plus "only", adding "and NN paise" only when paise are non-zero. Aadhaar masks to `XXXXXXXX1234`, bank account to `****7890`-style last four; PAN and IFSC are shown in full; missing values are `—`.
- Attendance defaults are working days 22, paid days 22, paid leave 0, LWP 0, editable per employee. `attendance`/`leave_requests` are never read.
- Deduction heads are capped in order EPF, ESI, PT, TDS to the payroll line's existing deduction budget so no head is negative and net pay is preserved.
- Navigation: dashboard at `/internal/payslips` (`?run_id=…` filters a run); editor at `/internal/payslips/build?run_id=…`; success redirects to the dashboard. Never press Generate on the seeded run `408f0c50-3bcb-4a2d-bebb-0dfccb8c26f6` during verification — use a scratch run only.
- The working tree already contains unrelated user changes (`HANDOFF.md`, `web/AGENTS.md`, `web/next.config.ts`, guide deliverables, `.superpowers/`). Never stage or commit; leave all new and modified files unstaged.

## Review Focus

- **Only some employees are selected for regeneration.** Expected: only their slips are deleted/rebuilt; other slips in the run stay byte-for-byte unchanged. Pinned by Task 3 API test `partial regeneration preserves unselected slips`.
- **EPF + ESI + PT exceed an employee's existing deductions.** Expected: heads are capped in order, no negative amount, net unchanged. Pinned by Task 1 pure test `deductions template caps to preserve net` and Task 3 API test `capped deductions preserve net`.
- **A legacy slip has no `slip_data`.** Expected: totals render with a clear notice and no PDF links; app does not crash. Pinned by Task 5 UI test `legacy slip renders notice without pdf links`.
- **An unauthenticated or legacy PDF request.** Expected: `401`/`404` JSON, never an HTML login page or a broken PDF. Pinned by Task 4 HTTP test `unauthenticated pdf request returns 401`.
- **Missing PAN/UAN/bank and attendance on the employee row.** Expected: placeholders and `—` appear, not raw `null`/`undefined`, and the slip still generates. Pinned by Task 1 test `snapshot stores defaults and attendance placeholders` and Task 5 UI test `missing identifiers render as placeholders`.

---

### Task 1: Pure payslip domain module and check harness

**Files:**
- Create: `web/src/lib/payslip.ts`
- Create: `web/scripts/payslip-check.mts`
- Test: `web/scripts/payslip-check.mts`

**Interfaces:**
- Consumes: `COMPANY` from `web/src/lib/company.ts`.
- Produces:
  - `export type ComponentRow = { label: string; amount: number }`
  - `export type Attendance = { workingDays: number; paidDays: number; paidLeave: number; lwp: number }`
  - `export type SlipDefaults = { payDate: string; place: string; signatory: string; pan: string; uan: string; pfNumber: string; esiNumber: string; bankName: string; bankAccount: string; ifsc: string; address: string; employmentType: string }`
  - `export type EmployeeSlipInput = { employeeId: string; employeeName: string; department: string; designation: string; joiningDate: string; employmentType: string; pan: string; aadhaar: string; uan: string; pfNumber: string; esiNumber: string; address: string; bankName: string; bankAccount: string; ifsc: string; gross: number; deductions: number; attendance: Partial<Attendance>; earnings: ComponentRow[]; deductionsRows: ComponentRow[] }`
  - `export type PayslipSnapshot` exactly as in the spec's `slip_data` block (`version: 1`, `slipNumber`, `period`, `payDate`, `place`, `signatory`, `employer`, `employee`, `attendance`, `earnings`, `deductions`, `employerContributions`, `totals`).
  - `export type GenerateRequest = { payrollRunId: string; defaults: SlipDefaults; employees: Array<{ employeeId: string; attendance: Partial<Attendance>; earnings: ComponentRow[]; deductionsRows: ComponentRow[] }> }`
  - `export function amountInWords(amount: number): string`
  - `export function maskAadhaar(value: string | null | undefined): string`
  - `export function maskBankAccount(value: string | null | undefined): string`
  - `export function makeSlipNumber(id: string, period: string): string`
  - `export function buildEarningsTemplate(gross: number): ComponentRow[]`
  - `export function buildDeductionsTemplate(gross: number, basic: number, budget: number): ComponentRow[]`
  - `export function buildEmployerContributions(gross: number, basic: number): ComponentRow[]`
  - `export function buildPayslipSnapshot(args: { id: string; period: string; defaults: SlipDefaults; employee: EmployeeSlipInput }): PayslipSnapshot`
  - `export function parsePayslipSnapshot(raw: string | null | undefined): PayslipSnapshot | null`
  - `export function parseGenerateRequest(body: unknown): GenerateRequest` (throws `Error` on invalid input).

- [ ] **Step 1: Write the failing check harness**

Create `web/scripts/payslip-check.mts` with a tiny assert helper and these named tests, importing from `../src/lib/payslip`:
`amount in words handles sample net` (`amountInWords(45000) === "Forty five thousand only"`), `amount in words handles paise` (`amountInWords(1234.56) === "One thousand two hundred thirty four and 56 paise"`), `aadhaar and bank account are masked` (`maskAadhaar("123456789012") === "XXXXXXXX9012"`, `maskBankAccount("1234567890") === "****7890"`, both return `—` for null), `slip number is derived from period and id` (`makeSlipNumber("abcdef12-3456-7890-abcd-ef1234567890", "Nov 2026") === "SLP-202611-ABCDEF12"`), `earnings template balances to gross` (gross 50000 yields Basic 20000, HRA 10000, Dearness allowance 5000, Conveyance 2500, Special allowance 12500 and sum 50000), `deductions template caps to preserve net` (gross 10000, basic 4000, budget 500 yields EPF 480, ESI 20, Professional tax 0, TDS 0, sum 500), `employer contributions are informational` (gross 50000, basic 20000 yields EPF employer 2400 and no ESI employer), `snapshot stores defaults and attendance placeholders` (defaults PAN `AAAAQ1234F`, payDate `2026-11-30`, place `Mumbai`, signatory `Finance Head`; employee PAN null renders `—`; attendance defaults 22/22/0/0; totals gross 50000, deductions 5000, net 45000 and `netInWords === "Forty five thousand only"`), `parse snapshot rejects junk` (`parsePayslipSnapshot("not json") === null` and `parsePayslipSnapshot("{}") === null`), `generate request rejects empty employees`, `generate request rejects negative amounts and empty labels` (each throws). Leave a comment that later tasks append nothing to this file.

- [ ] **Step 2: Run it to verify it fails**

Run from `web/`: `npx tsx scripts/payslip-check.mts`
Expected: FAIL with "Cannot find module '../src/lib/payslip'" (or equivalent).

- [ ] **Step 3: Implement `web/src/lib/payslip.ts`**

Export exactly the types and functions from the Interfaces block. Pure module: no DB calls, no `await`, no React. Use integer paise with half-up rounding. `buildDeductionsTemplate` allocates EPF (12% of basic), then ESI (1.75% of gross when gross ≤ 21000), then PT (200), then TDS (remainder), each capped to the remaining budget. `buildPayslipSnapshot` derives totals from the posted arrays and applies `makeSlipNumber(id, period)`. `parseGenerateRequest` manually validates required strings, finite non-negative amounts and non-empty labels without zod.

- [ ] **Step 4: Run the check to verify it passes**

Run: `npx tsx scripts/payslip-check.mts`
Expected: PASS with all named tests.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/payslip.ts web/scripts/payslip-check.mts
git commit -m "feat: add pure salary slip snapshot domain helpers"
```

---

### Task 2: Idempotent `slip_data` migration

**Files:**
- Create: `web/scripts/add-payslip-slip-data.mjs`
- Test: manual schema check (no automated file)

**Interfaces:**
- Consumes: `mysql2/promise` and the same DB credentials as `web/src/lib/db.ts`.
- Produces: `node scripts/add-payslip-slip-data.mjs` adds `slip_data LONGTEXT NULL` to `payslips` if absent, is safe to re-run, and prints `slip_data ready` on success.

- [ ] **Step 1: Write the migration script**

Create `web/scripts/add-payslip-slip-data.mjs`. Read `SHOW COLUMNS FROM payslips LIKE 'slip_data'`; if no row, execute `ALTER TABLE payslips ADD COLUMN slip_data LONGTEXT NULL`. Close the connection in `finally`. No other schema changes.

- [ ] **Step 2: Run it twice**

Run from `web/`: `node scripts/add-payslip-slip-data.mjs` twice.
Expected: first run prints `slip_data ready`; second run also prints `slip_data ready` with no duplicate-column error.

- [ ] **Step 3: Verify the column shape**

Run: `node -e "const m=require('mysql2/promise');(async()=>{const c=await m.createConnection({host:'localhost',user:'qsa_user',password:'Qsa@Demo2026',database:'qsa_erp'});const [r]=await c.query(\"SHOW COLUMNS FROM payslips LIKE 'slip_data'\");console.log(r[0].Type);await c.end()})()"`
Expected: prints `longtext`.

- [ ] **Step 4: Commit**

```bash
git add web/scripts/add-payslip-slip-data.mjs
git commit -m "feat: add idempotent slip_data migration"
```

---

### Task 3: Generate API and scratch-run seed

**Files:**
- Modify: `web/src/app/api/payslips/generate/route.ts`
- Create: `web/scripts/payslip-e2e-seed.mjs`
- Create: `temp/verify_payslip_generate_api.py`
- Test: `temp/verify_payslip_generate_api.py`

**Interfaces:**
- Consumes: `query`, `pool` from `web/src/lib/db.ts`; `getProfile`, `admitsRole` from `web/src/lib/auth.ts`; all exports of Task 1.
- Produces: `POST /api/payslips/generate` accepting the `GenerateRequest` JSON shape and returning `{ data: { count }, error: null }`; `node scripts/payslip-e2e-seed.mjs create` prints JSON `{ runId, employeeIds }`; `node scripts/payslip-e2e-seed.mjs cleanup <runId>` removes that scratch data.

Route behaviour: 401 without profile, 403 without admin/finance, 400 on `parseGenerateRequest` error or when a submitted employee is not on the run. Load the run and its lines, then in one mysql2 transaction: delete slips for **only** submitted employee ids, insert one slip per submitted employee with `slip_data` JSON plus serialized head strings in `earnings_detail`/`deductions_detail` (truncate to 500 chars), update those `payroll_lines` rows from snapshot totals, set `payroll_runs.total_amount` to `SUM(net)` over all slips of the run and status `processed`. Roll back and return 500 on error.

Seed behaviour: create a run with period `Nov 2026 (scratch)` and two lines (gross 50000/deductions 5000/net 45000 and gross 30000/deductions 3000/net 27000) using two real employee ids from `employees`; insert a legacy slip with `slip_data IS NULL` for the second employee. Cleanup deletes `payslips`, `payroll_lines`, `payroll_runs` for the given run id.

- [ ] **Step 1: Write the failing API check**

Create `temp/verify_payslip_generate_api.py` using Python Playwright `APIRequestContext` against `http://localhost:3000`. Login via `POST /api/auth/login` with `admin@qsa-demo.in` / `Qsa@Demo2026`. Seed a scratch run by calling `node scripts/payslip-e2e-seed.mjs create` with `cwd="web"` via `subprocess`, parse its JSON, and assert named checks: `unauthenticated request returns 401`, `empty employee selection returns 400`, `generation creates snapshot slips`, `partial regeneration preserves unselected slips`, `capped deductions preserve net`, `run total is sum of nets`. For a valid request, submit only the first employee with defaults (`payDate` `2026-11-30`, `place` `Mumbai`, `signatory` `Finance Head`, all fallback IDs empty) and earnings/deductions from the seeded line. Assert via `GET /api/payslips?run_id=<runId>` that the first row has `slip_data.version === 1`, the second row still has `slip_data === null`, and the run total equals the first generated net. Clean up the scratch run in `finally` with the `cleanup` command. Print `SKIP` rather than fail only if the dev server is unreachable.

- [ ] **Step 2: Run it to verify it fails**

Run: `python temp/verify_payslip_generate_api.py`
Expected: FAIL because the generate API rejects the new payload / never writes `slip_data`.

- [ ] **Step 3: Implement the scratch seed helper**

Create `web/scripts/payslip-e2e-seed.mjs` with the `create`/`cleanup` commands described above. Use `crypto.randomUUID()` and the same DB credentials as Task 2. Print only JSON to stdout.

- [ ] **Step 4: Implement the generate route**

Replace `web/src/app/api/payslips/generate/route.ts` with the behaviour above. Use `await pool.getConnection()` and explicit `beginTransaction`/`commit`/`rollback`/`release`. Do not echo client totals: recompute from `buildPayslipSnapshot`. Keep `runtime` implicit (Node by default) unless a typecheck requires otherwise.

- [ ] **Step 5: Run the API check**

Run: `python temp/verify_payslip_generate_api.py`
Expected: PASS with all six named checks and no error output.

- [ ] **Step 6: Run the pure check and commit**

Run: `npx tsx scripts/payslip-check.mts` (expected PASS), then commit:

```bash
git add web/src/app/api/payslips/generate/route.ts web/scripts/payslip-e2e-seed.mjs temp/verify_payslip_generate_api.py
git commit -m "feat: generate full salary slip snapshots in one transaction"
```

---

### Task 4: Payslip PDF renderer and authenticated route

**Files:**
- Create: `web/src/components/payslip-pdf.tsx`
- Create: `web/src/app/api/payslips/[id]/pdf/route.ts`
- Create: `temp/verify_payslip_pdf.py`
- Test: `temp/verify_payslip_pdf.py`

**Interfaces:**
- Consumes: `PayslipSnapshot`, `parsePayslipSnapshot` from Task 1; `COMPANY` from `web/src/lib/company.ts`; `getProfile`, `admitsRole` from `web/src/lib/auth.ts`; `query` from `web/src/lib/db.ts`; `renderToBuffer` from installed `@react-pdf/renderer` (verify exact import in Step 1).
- Produces: `export function PayslipPdf({ slip }: { slip: PayslipSnapshot }): React.ReactElement` and `export async function renderPayslipPdf(slip: PayslipSnapshot): Promise<Buffer>`; `GET /api/payslips/[id]/pdf` with `?download=1` for attachment.

PDF template rules: A4 with 40pt padding, Helvetica only, `Rs. ` amounts, centred `QSA INDUSTRIES` header with GSTIN/PAN line, slip number/period/pay date line, two-column employee/employer identity blocks, earnings and deductions tables with totals, informational employer contributions, attendance row, net-pay-with-words banner, place/date/signatory footer and `This is a computer-generated statement.` Every field in `PayslipSnapshot` appears in the PDF.

- [ ] **Step 1: Verify the installed renderer API**

Read the installed `@react-pdf/renderer` entry points/types under `web/node_modules/@react-pdf/renderer/` and confirm the `Document`/`Page`/`View`/`Text` imports and buffer-render function name. Record the confirmed import line in the task notes; do not assume an API from memory.

- [ ] **Step 2: Write the failing HTTP check**

Create `temp/verify_payslip_pdf.py` using Playwright `APIRequestContext`. Seed a scratch run with `web/scripts/payslip-e2e-seed.mjs create`, generate one slip with the API using the same payload shape as Task 3, then assert named checks: `unauthenticated pdf request returns 401`, `legacy slip returns 404`, `view response is an inline pdf` (status 200, `application/pdf`, `inline`, body starts `%PDF-`), `download response is an attachment with a safe filename` (contains `attachment`, filename matches `[A-Za-z0-9._-]+`, no spaces/quotes). Clean up in `finally`. Run from the repository root.

- [ ] **Step 3: Run it to verify it fails**

Run: `python temp/verify_payslip_pdf.py`
Expected: FAIL with 404 on the PDF URL.

- [ ] **Step 4: Implement the renderer**

Create `web/src/components/payslip-pdf.tsx` with `PayslipPdf` and `renderPayslipPdf` following the template rules. No `"use client"` directive. Keep styles as small internal objects in the one file.

- [ ] **Step 5: Implement the route**

Create `web/src/app/api/payslips/[id]/pdf/route.ts`: `export const runtime = "nodejs"`; parse `ctx.params` as a Promise per `web/node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`; 401 without profile, 403 without admin/finance, 404 for missing/legacy slip; sanitize filename with `[^A-Za-z0-9._-]` removal; return the buffer with `Content-Type: application/pdf`, `Cache-Control: no-store` and `inline`/`attachment` disposition.

- [ ] **Step 6: Run the HTTP check**

Run: `python temp/verify_payslip_pdf.py`
Expected: PASS with all four named checks.

- [ ] **Step 7: Commit**

```bash
git add web/src/components/payslip-pdf.tsx "web/src/app/api/payslips/[id]/pdf/route.ts" temp/verify_payslip_pdf.py
git commit -m "feat: add payslip PDF view and download route"
```

---

### Task 5: Screen-first payslip dashboard

**Files:**
- Modify: `web/src/app/internal/payslips/page.tsx`
- Create: `web/src/components/payslip-dashboard.tsx`
- Delete: `web/src/components/generate-slips-button.tsx`
- Create: `temp/verify_payslip_dashboard.py`
- Test: `temp/verify_payslip_dashboard.py`

**Interfaces:**
- Consumes: `DataPanel`, `EmptyState`, `PortalShell` from existing components; `requireProfile` from `web/src/lib/auth.ts`; `query` from `web/src/lib/db.ts`; `parsePayslipSnapshot` from Task 1; `formatNumber` from `web/src/lib/format.ts`.
- Produces: `export function PayslipDashboard({ slips, runId }: { slips: any[]; runId?: string }): React.ReactElement` rendering full cards, or a `PortalShell`-ready subtree.

Card rules: header shows employee name, period and slip number; prominent net-pay figure with gross/deductions summary; side-by-side earnings and deductions lists; statutory/bank strip; attendance line; amount in words; employer block; pay date/place/signatory; View PDF and Download PDF links for full slips. Legacy slips show only totals plus `Detailed slip not available — regenerate to create the full slip` and no PDF links. When `runId` is present, show a `Build & generate slips` link to `/internal/payslips/build?run_id=<runId>`. Add a print stylesheet rule in the component (or existing global CSS) so one card prints cleanly.

- [ ] **Step 1: Write the failing UI check**

Create `temp/verify_payslip_dashboard.py` with Playwright. Seed and generate a scratch run as in Task 4. Login by navigating directly to `/login/internal` and filling `Work email` / `Password`, clicking `Sign in to Internal operations`, and waiting for a URL ending `/internal` (not `/login/internal`). Assert named checks: `full slip shows every statutory section` (net ₹45,000, `Forty five thousand only`, Basic/HRA/EPF/Professional tax labels, UAN/PAN/EPF/ESI/bank strip, `22/22`, pay date, place, signatory), `build link points to the editor`, `legacy slip renders notice without pdf links`, `all slips page still loads`. Use a screenshot at `temp/payslips-full.png` for visual review. Clean up scratch data in `finally`.

- [ ] **Step 2: Run it to verify it fails**

Run: `python temp/verify_payslip_dashboard.py`
Expected: FAIL because the current page has no full-slip fields.

- [ ] **Step 3: Implement the dashboard component**

Create `web/src/components/payslip-dashboard.tsx` as a server component following the card rules. Use `parsePayslipSnapshot` per row; never render raw `null`/`undefined`. Keep all amount formatting through `formatNumber`.

- [ ] **Step 4: Implement the page and remove the old button**

Modify `web/src/app/internal/payslips/page.tsx` to keep the existing `requireProfile(["admin", "finance"])`, queries and `PortalShell`, then render `<PayslipDashboard slips={rows} runId={runId} />`. Delete `web/src/components/generate-slips-button.tsx` after confirming no other import remains (`grep` for `GenerateSlipsButton`).

- [ ] **Step 5: Run the UI check**

Run: `python temp/verify_payslip_dashboard.py`
Expected: PASS with all four named checks.

- [ ] **Step 6: Commit**

```bash
git add web/src/app/internal/payslips/page.tsx web/src/components/payslip-dashboard.tsx
git rm web/src/components/generate-slips-button.tsx
git add temp/verify_payslip_dashboard.py
git commit -m "feat: render screen-first full salary slip dashboard"
```

---

### Task 6: Build and generate editor

**Files:**
- Create: `web/src/app/internal/payslips/build/page.tsx`
- Create: `web/src/components/build-slips-form.tsx`
- Create: `temp/verify_payslip_build_page.py`
- Test: `temp/verify_payslip_build_page.py`

**Interfaces:**
- Consumes: `buildEarningsTemplate`, `buildDeductionsTemplate`, `buildEmployerContributions`, `GenerateRequest` from Task 1; `requireProfile`, `admitsRole`; `query` from `web/src/lib/db.ts`; `useRouter` from `next/navigation`.
- Produces: `GET /internal/payslips/build?run_id=…` and a client form that POSTs the `GenerateRequest` payload then redirects to `/internal/payslips?run_id=…`.

Page rules: server component requires `admin`/`finance`, loads the run and its payroll lines joined to employees, prefills each employee's earnings/deductions from the templates and attendance 22/22/0/0, and passes plain serializable props to the client form. Form rules: three sections as in the mockup — (1) employee checkboxes with designation and editable attendance inputs, (2) shared head labels with one editable amount input per selected employee per label plus add/remove head actions that apply to all employees, (3) slip defaults for pay date/place/signatory/fallback IDs. Show the regeneration warning limited to selected employees. Submit via `fetch("/api/payslips/generate")`, show server errors inline, then `router.push` to the dashboard.

- [ ] **Step 1: Write the failing UI check**

Create `temp/verify_payslip_build_page.py` with Playwright. Seed a scratch run as in Task 5. Assert named checks: `editor lists run employees with attendance defaults`, `shared heads have per-employee amount inputs`, `slip defaults are editable`, `regeneration warning names selected employees`, `submit redirects to dashboard with edited amounts` (change Arjun's Basic from 20000 to 25000, keep other heads, submit, confirm dashboard net rose by 5000 and the redirect URL contains the run id). Clean up scratch data in `finally`.

- [ ] **Step 2: Run it to verify it fails**

Run: `python temp/verify_payslip_build_page.py`
Expected: FAIL with 404 on the build URL.

- [ ] **Step 3: Implement the build page**

Create `web/src/app/internal/payslips/build/page.tsx` with `searchParams: Promise<{ run_id?: string }>`, the same role guard as the dashboard, a 404/empty state for a missing run, and template props built with Task 1 functions.

- [ ] **Step 4: Implement the client form**

Create `web/src/components/build-slips-form.tsx` with `"use client"`, typed props for run/employees/defaults, local state for selection/attendance/head amounts/defaults, and the submit handler above. Use existing Tailwind token colours (`#15221b`, `#d8f35b`, `#dfe6dc`, `#6f8c3b`) to match the app.

- [ ] **Step 5: Run the UI check**

Run: `python temp/verify_payslip_build_page.py`
Expected: PASS with all five named checks.

- [ ] **Step 6: Commit**

```bash
git add web/src/app/internal/payslips/build/page.tsx web/src/components/build-slips-form.tsx temp/verify_payslip_build_page.py
git commit -m "feat: add build and generate salary slips editor"
```

---

### Task 7: Final verification and workspace hygiene

**Files:**
- No product files; temporary verification scripts only.
- Test: all checks from Tasks 1, 3, 4, 5 and 6.

**Interfaces:**
- Consumes: every command produced by earlier tasks.
- Produces: a verified working tree with no scratch payroll run left behind.

- [ ] **Step 1: Run every check**

Run from `web/`:
`npx tsx scripts/payslip-check.mts`
`python ../temp/verify_payslip_generate_api.py`
`python ../temp/verify_payslip_pdf.py`
`python ../temp/verify_payslip_dashboard.py`
`python ../temp/verify_payslip_build_page.py`
Expected: all PASS; each script prints no `ERROR` and cleans its scratch run.

- [ ] **Step 2: Run static gates**

Run from `web/`: `npm run typecheck`, `npm run lint`, `npm run build`.
Expected: all exit 0. Fix any issue in the owning task's files, re-run that task's check, then re-run the gates.

- [ ] **Step 3: Confirm seeded data and unrelated work are intact**

Verify the seeded run still has exactly one slip and no `slip_data` was written to it (query via mysql2 one-liner). Run `git status --short` and confirm guide deliverables and pre-existing uncommitted files are still present and unstaged.

- [ ] **Step 4: Remove temporary inspection artifacts**

Delete only the exploration artifacts from the earlier design phase: `temp/inspect_payslips.py`, `temp/inspect_login.py`, `temp/inspect_payslip_schema.mjs`, `web/scripts/inspect-payslip-schema.mjs`, `web/scripts/inspect-tables.mjs`, `temp/inspect_payroll.py`, `temp/payslips_current.png`, `temp/payroll.png`, `temp/payslips-run.png`. Keep the five verification scripts from this plan in `temp/` for repeatability. Do not commit any `temp/` file that was not already committed in its owning task.

- [ ] **Step 5: Final status**

Run `git status --short`.
Expected: no staged files, no scratch-run data, and only the pre-existing unrelated uncommitted work plus any intentionally untracked guide deliverables.
