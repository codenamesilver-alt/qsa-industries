# Design — QSA Industries ERP Master Guide

**Date:** 2026-11-27  
**Status:** Awaiting approval  
**Decision source:** User selected “Narrative role playbook with an A–Z appendix”.

## Goal

Produce one comprehensive, properly indexed PDF that teaches an operator how to run QSA Industries ERP role by role: where to go, what to click, what each step does, what it produces, and which role receives the handoff next. The guide must be based on verified code and live screens, not invented steps.

## Audience and reading model

Primary reader: a new or cross-training staff member who knows their role and needs to master the system end to end. Secondary reader: a manager checking how roles connect.

Reading order:

1. Quick start and sign-in.
2. Cross-role handoff map.
3. Role-by-role playbook chapters.
4. Shared document/PDF workflow.
5. A–Z screen appendix.
6. Alphabetical index and glossary.

A reader should be able to enter at their role chapter and follow the numbered steps directly.

## Structure

The PDF will contain these parts:

| Part | Content |
|---|---|
| Cover | Title, scope, generated date, demo environment, validity note |
| How to use this guide | Reading model, role map, conventions, status/limitation notation |
| 1. Quick start | Landing page, portal chooser, sign-in, session, sign-out, unauthorized page |
| 2. Cross-role handoff map | Lead-to-order-to-cash, procure-to-stock, production-to-quality, payroll-to-payslip; who acts next |
| 3. Administrator and platform foundation | Users, roles/permissions, departments, designations, org chart, modules, settings, audit, notifications, tickets, global search, admin/dealer master, dealer onboarding |
| 4. Procurement and inventory | Purchase orders, receipt into stock, purchase invoices, stock ledger, adjustments, batches, reorder rules, demand forecasts |
| 5. Production and quality | Production runs with material consumption, QC verdicts, batch receipt, asset register |
| 6. Sales management | Dashboard, proxy orders, manual orders, approvals, escalation, director decision, reports, team reassignment, CRM registers |
| 7. Dealer portal | Dashboard, catalog checkout, pending-order edits, order tracking, document links |
| 8. Logistics and delivery | Dispatch queue, dispatch action, delivery confirmation, delivery tracking events, visit/communication logs |
| 9. Finance and accounting | Invoice generation/manual invoices, payments, credit/debit notes, ageing, expenses, bank accounts/statements, Tally export, financial periods, reports |
| 10. People operations | Employee onboarding, attendance, leave, payroll runs, payslip generation |
| 11. Documents and PDF workflow | Printable HTML documents, View/Download PDF links, auth contract, filename and type rulings, debit-note exception |
| Appendix A | Screen atlas: every reachable `page.tsx` route with URL, purpose, roles, primary action, and current-state note |
| Appendix B | Alphabetical index with PDF page numbers and chapter/section references |
| Appendix C | Glossary of ERP terms and status values used in the app |

Each role chapter will use the same shape:

1. **Where you land and what you own** — landing screen, navigation items, responsibilities.
2. **Workflows** — numbered, click-by-click steps using exact UI labels and URLs.
3. **Screenshots** — live captures at the highest-value state for each workflow.
4. **Outputs and handoffs** — records written, document produced, next role.
5. **Current limitations** — no approval action, stubbed loader, raw-ID field, or unimplemented automation, stated plainly.

## Scope boundaries

In scope:

- All 57 reachable `page.tsx` routes under `web/src/app`.
- All role-visible navigation paths from `web/src/lib/portal-nav.tsx` and `web/src/lib/portal-config.tsx`.
- Every primary create/edit/approve/dispatch/deliver/generate/export action found in the recon reports.
- Status sequences, document outputs, and handoffs between roles.

Out of scope:

- Internal API branch coverage, SQL schema detail, and deployment/devops procedures (already covered by `README.md` and `HANDOFF.md`).
- Empty states that carry no instruction, except where an empty state is the honest current behaviour of a stubbed screen.
- Every possible filter permutation or validation message.

Anything unverified live will be labelled **Not verified live** or **Current limitation** rather than described as working.

## Screenshot plan

- Tool: native Python Playwright with headless Chromium, per `webapp-testing` skill.
- Server: already running at `http://localhost:3000`; verified `GET /login` returns `200`.
- Accounts: demo accounts with password `Qsa@Demo2026`. Use the narrowest role that can reach each screen.
- Viewport: 1600×1000 device scale 1; capture the relevant panel or full page when a register needs context.
- Storage: `temp/master-guide-shots/`, descriptive filenames such as `03-admin-create-user.png`.
- Capture policy:
  - Prefer seeded data. Fill forms to show the state before Save without submitting when a seeded example already exists.
  - Create only harmless demo records when no seeded row can demonstrate a workflow; note those captures as demo data.
  - Never capture passwords, session cookies, or personal data beyond the demo fixtures.
  - Re-snapshot after every navigation; no stale locators.

Targeted screenshot states include portal chooser, role-specific sidebars, filled create forms, expanded registers with action buttons, approval/dispatch/delivery states, PDF link columns, document detail pages, payroll generation, reports with date range, and dealer catalog with quantities entered.

## PDF production

1. Write a print-styled HTML source at `docs/erp-master-guide.html`, embedding screenshots as relative files with absolute filesystem resolution at render time.
2. Use Chromium `page.pdf()` (real PDF bytes, not a browser print dialog) with A4, margins, running headers/footers, and `print-background: true`.
3. Use `pypdf` to add PDF outline bookmarks for every chapter, appendix, and major section.
4. Generate page numbers in two passes:
   - Pass 1: render with placeholder TOC page numbers.
   - Extract heading text per PDF page; map each heading to its page.
   - Pass 2: render with real page numbers; re-verify the mapping is unchanged.
5. Final output: `docs/QSA_Industries_ERP_Master_Guide.pdf`.

Rationale: HTML/CSS gives precise control over prose, tables, callouts, and image placement; Chromium produces a real PDF; `pypdf` supplies proper PDF navigation and page-number verification.

## Verification

Before reporting completion:

- PDF exists, opens with `pypdf`, and has a non-trivial page count and file size.
- Bookmark count equals the intended chapter/section/appendix outline; bookmarks point to valid pages.
- Every screenshot referenced in the HTML exists on disk and appears in the PDF image list.
- TOC page numbers match extracted heading pages after the second pass.
- Text extraction contains key terms: role names, `View PDF`, `Download PDF`, `credit-note`, `Qsa@Demo2026`, and each portal URL.
- No unrelated working-tree changes are staged, committed, overwritten, or deleted.

## Deliverables

- `docs/QSA_Industries_ERP_Master_Guide.pdf` — final indexed master guide.
- `docs/erp-master-guide.html` — editable source used to render the PDF.
- `temp/master-guide-shots/` — live screenshot evidence used in the guide.

## Approval required

Approve this design before implementation. On approval, the next step is to invoke `writing-plans`, create the implementation plan, then execute it with verification.
