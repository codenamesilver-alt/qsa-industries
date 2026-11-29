from __future__ import annotations

import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "temp" / "master-guide-manifest.json"
OUT = ROOT / "docs" / "erp-master-guide.html"

CSS = """
@page { size: A4; margin: 18mm 16mm 20mm; }
@page :first { margin: 24mm 16mm 20mm; }
html { font-size: 10pt; }
body { font-family: Arial, Helvetica, sans-serif; color: #17231b; line-height: 1.34; margin: 0; }
p { margin: 0 0 6pt; }
h1 { font-size: 25pt; color: #146c43; margin: 0 0 10pt; line-height: 1.12; }
h2 { font-size: 16pt; color: #146c43; margin: 0 0 8pt; padding-bottom: 3pt; border-bottom: 1.5pt solid #146c43; break-after: avoid; }
h3 { font-size: 11.5pt; color: #0f5132; margin: 10pt 0 4pt; break-after: avoid; }
h4 { font-size: 10pt; color: #0f5132; margin: 7pt 0 3pt; }
ul, ol { margin: 0 0 8pt; padding-left: 17pt; }
li { margin-bottom: 3pt; }
a { color: #0f5132; text-decoration: none; }
.cover { break-after: page; padding-top: 34mm; }
.cover .tile { display: inline-block; width: 22mm; height: 22mm; line-height: 22mm; text-align: center; background: #146c43; color: #fff; font-size: 17pt; font-weight: bold; border-radius: 3mm; margin-bottom: 12pt; }
.cover .subtitle { font-size: 13pt; color: #3f5a49; margin-bottom: 18pt; }
.cover .meta { font-size: 9pt; color: #52655a; }
.cover .brandline { margin-top: 26pt; padding-top: 8pt; border-top: 1pt solid #d8e3dc; }
nav#toc { break-after: page; }
nav#toc h2 { margin-bottom: 10pt; }
#toc-entries p { display: flex; justify-content: space-between; border-bottom: 0.5pt dotted #c7d5cd; padding: 3pt 0; margin: 0; }
#toc-entries .pageno { color: #52655a; }
section.chapter { break-before: page; }
.lead { font-size: 10.5pt; color: #344b3d; margin-bottom: 8pt; }
.callout { border-left: 3pt solid #146c43; background: #f1f7f3; padding: 6pt 9pt; margin: 7pt 0; break-inside: avoid; }
.limit { border-left-color: #b26a00; background: #fff6e8; }
.note { border-left-color: #2b6cb0; background: #eef5fb; }
figure { margin: 8pt 0 10pt; break-inside: avoid; text-align: center; }
figure img { width: 100%; max-height: 105mm; object-fit: contain; border: 0.6pt solid #c7d5cd; border-radius: 1mm; background: #fff; }
figcaption { font-size: 8.3pt; color: #52655a; margin-top: 3pt; text-align: left; }
table { width: 100%; border-collapse: collapse; font-size: 7.6pt; margin: 6pt 0 10pt; }
th { background: #146c43; color: #fff; text-align: left; padding: 4pt; border: 0.5pt solid #146c43; }
td { padding: 3pt 4pt; border: 0.5pt solid #d8e3dc; vertical-align: top; }
tbody tr:nth-child(even) td { background: #f6f9f7; }
code { font-family: Consolas, monospace; font-size: 8.4pt; background: #f1f4f2; padding: 0 2pt; }
.index-list { column-count: 2; column-gap: 12mm; font-size: 8.4pt; }
.index-term { break-inside: avoid; margin-bottom: 2pt; }
.index-term .pageno { color: #52655a; }
.glossary dt { font-weight: bold; color: #0f5132; margin-top: 5pt; }
.glossary dd { margin: 1pt 0 4pt 10pt; font-size: 9pt; }
.small { font-size: 8.5pt; color: #52655a; }
.role-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4pt 12pt; font-size: 9pt; }
.role-grid div { border-bottom: 0.5pt dotted #c7d5cd; padding: 2pt 0; }
"""

DATA = json.loads(MANIFEST.read_text(encoding="utf-8"))
SHOTS = {item["id"]: item for item in DATA["screenshots"]}
USED_SHOTS: list[str] = []


def esc(text: str) -> str:
    return html.escape(text, quote=False)


def fig(shot_id: str) -> str:
    item = SHOTS[shot_id]
    if shot_id in USED_SHOTS:
        raise AssertionError(f"screenshot used twice: {shot_id}")
    USED_SHOTS.append(shot_id)
    name = Path(item["file"]).name
    caption = esc(item["caption"])
    return f'<figure><img src="../temp/master-guide-shots/{name}" alt="{caption}"><figcaption>{caption}</figcaption></figure>'


def heading(tag: str, key: str, title: str) -> str:
    return f'<{tag} data-outline="{key}" data-page-key="{key}">{esc(title)}</{tag}>'


def sec_head(section_id: str, key: str, title: str) -> str:
    return f'<h2 id="{section_id}" data-outline="{key}" data-page-key="{key}">{esc(title)}</h2>'


def ol(items: list[str]) -> str:
    return "<ol>" + "".join(f"<li>{item}</li>" for item in items) + "</ol>"


def note(text: str, kind: str = "note") -> str:
    return f'<div class="callout {kind}">{text}</div>'


TOC_ENTRIES = [
    ("toc", "Contents"),
    ("quick-start", "Quick start"),
    ("handoff-map", "Cross-role handoff map"),
    ("admin", "Administrator and platform"),
    ("procurement", "Procurement and inventory"),
    ("production", "Production and quality"),
    ("sales", "Sales management"),
    ("dealer", "Dealer portal"),
    ("logistics", "Logistics and delivery"),
    ("finance", "Finance and accounting"),
    ("people", "People operations"),
    ("documents", "Document and PDF workflow"),
    ("appendix-a", "Appendix A — screen atlas"),
    ("appendix-b", "Appendix B — index"),
    ("appendix-c", "Appendix C — glossary"),
]

INDEX_TERMS = {
    "Access denied": "quick-start",
    "Account register": "fin-bank",
    "Add asset": "prod-assets",
    "Add bank account": "fin-bank",
    "Add entry": "fin-bank",
    "Add lead": "sales-crm",
    "Add opportunity": "sales-crm",
    "Adjustment": "proc-stock",
    "Administrator": "admin",
    "Ageing": "fin-hub",
    "Approve": "sales-approvals",
    "Approved": "sales-orders",
    "Apply for leave": "people-leave",
    "Apply range": "sales-reports",
    "Asset": "prod-assets",
    "Attendance": "people-attendance",
    "Audit log": "admin-ops",
    "Batch": "prod-qc",
    "Bank account": "fin-bank",
    "Bank statement": "fin-bank",
    "Catalog": "dealer-catalog",
    "Change password": "admin-people",
    "Choose another portal": "quick-start",
    "Circular note": "fin-notes",
    "Communications": "admin-ops",
    "Create note": "fin-notes",
    "Create period": "fin-periods",
    "Create payroll run": "fin-payroll",
    "Create quotation": "sales-crm",
    "Create ticket": "admin-ops",
    "Credit exposure": "fin-limits",
    "Credit note": "fin-notes",
    "Current limitation": "quick-start",
    "Dashboard": "quick-start",
    "Debit Note": "doc-debit",
    "Delivery board": "log-delivery",
    "Delivery tracking": "log-delivery",
    "Demand forecast": "proc-planning",
    "Department": "admin-people",
    "Designation": "admin-people",
    "Dealer dashboard": "dealer-dashboard",
    "Dealer onboarding": "admin-limits",
    "Dealer portal": "quick-start",
    "Dispatch queue": "log-dispatch",
    "Download Excel": "sales-reports",
    "Download PDF": "doc-links",
    "Download Tally CSV": "fin-hub",
    "Employee": "people-employees",
    "Escalate": "sales-approvals",
    "Expense": "fin-hub",
    "Financial period": "fin-periods",
    "Finance hub": "fin-hub",
    "Generate salary slips for this run": "fin-payroll",
    "Global search": "admin-ops",
    "GSTIN": "quick-start",
    "Internal operations": "quick-start",
    "Inventory": "proc-stock",
    "Invoice": "fin-invoices",
    "Invoice register": "fin-invoices",
    "Lead": "sales-crm",
    "Leave request": "people-leave",
    "Mark attendance": "people-attendance",
    "Mark dispatched": "log-dispatch",
    "Module": "admin-modules",
    "My orders": "dealer-orders",
    "Notification": "admin-ops",
    "Onboard employee": "people-employees",
    "Opportunity": "sales-crm",
    "Order queue": "sales-orders",
    "Override with remark": "sales-approvals",
    "Partial payment": "fin-invoices",
    "Password": "qs-signin",
    "Payroll": "fin-payroll",
    "Payslip": "fin-payroll",
    "Pending": "sales-orders",
    "Pending director approval": "sales-limits",
    "Permission matrix": "admin-access",
    "Purchase order": "proc-po",
    "Quality": "prod-qc",
    "Quotation": "sales-crm",
    "Raise purchase order": "proc-po",
    "Receive stock": "proc-receive",
    "Record QC verdict": "prod-qc",
    "Record production run": "prod-run",
    "Reject": "sales-approvals",
    "Reorder rule": "proc-planning",
    "Reassign a dealer": "sales-team",
    "Reporting": "sales-reports",
    "Roles and permissions": "admin-access",
    "Salary slip": "fin-payroll",
    "Save finance settings": "fin-settings",
    "Save module selection": "fin-settings",
    "Search by invoice number, dealer or amount": "fin-invoices",
    "Settings": "fin-settings",
    "Sign in to Dealer portal": "qs-signin",
    "Sign in to Internal operations": "qs-signin",
    "Sign in to Sales management": "qs-signin",
    "Stock ledger": "proc-stock",
    "Tally CSV": "fin-hub",
    "Team coverage": "sales-limits",
    "Team reporting": "sales-reports",
    "Ticket": "admin-ops",
    "Unauthorized": "quick-start",
    "Users and roles": "admin-people",
    "View PDF": "doc-links",
    "Visit report": "sales-crm",
    "Work email": "qs-signin",
}

GLOSSARY = [
    ("Administrator", "Platform owner who can reach every internal guard and admin-only screen."),
    ("Approved", "Sales order state after a manager or director decision; logistics can then dispatch it."),
    ("Batch", "Production lot tied to raw-material consumption and a QC verdict."),
    ("Credit note", "Document reducing customer liability; uses URL type credit-note."),
    ("Debit Note", "Display name for a debit adjustment that still uses URL type credit-note."),
    ("Delivery board", "Logistics screen for confirming delivered consignments; stubbed in this build."),
    ("Dealer", "External portal user who tracks orders and documents."),
    ("Discount scheme", "Rules for concessions available to finance and sales roles."),
    ("Dispatch queue", "Internal order list where logistics marks an approved order dispatched."),
    ("Financial period", "Accounting window that can be closed from /internal/periods."),
    ("GSTIN", "Tax identifier displayed in document headers as 27AAAAA0000A1Z5."),
    ("Invoice", "Customer demand document generated from dispatched orders or created manually."),
    ("Mark dispatched", "Logistics action that moves an approved order into transit."),
    ("Module", "Optional extended capability toggled in Settings and listed in the Modules hub."),
    ("Override with remark", "Manager action that approves an order despite a credit warning, recording a remark."),
    ("Partial payment", "Invoice payment recorded through Amount, Reference and Record."),
    ("Payroll run", "Grouped salary calculation that produces salary slips."),
    ("Pending", "Order state waiting for approval."),
    ("Pending director approval", "Escalated order state for a director decision."),
    ("Permission matrix", "Roles and permissions grid of write/read/edit/NA choices by designation."),
    ("Production run", "Recorded batch with material consumption and yield."),
    ("Purchase order", "Supplier order raised in /internal/purchasing and printable as a document."),
    ("QC verdict", "Quality decision recorded against a pending production run."),
    ("Reorder rule", "Low-stock replenishment configuration in /internal/reorder-rules."),
    ("Rejected", "Director decision that stops an escalated order."),
    ("Salary slip", "Payslip generated for a payroll run at /internal/payslips."),
    ("Sales director", "Role with the Director queue and Oversight navigation."),
    ("Sales manager", "Role with Approvals, Team reporting and Team navigation."),
    ("Sales rep", "Role that creates proxy/manual orders and works leads, opportunities and quotations."),
    ("Stock ledger", "Inventory movement history shown in /internal/inventory."),
    ("Team coverage", "Sales team reporting view; stubbed in this build."),
    ("Tally CSV", "Export produced from the finance hub and Settings."),
    ("View PDF", "Document link that returns an inline PDF response."),
    ("Download PDF", "Document link using ?download=1 that returns an attachment response."),
]

ATLAS = [
    ("/", "QSA Industries landing and portal entry.", "Any visitor", "Portal sign in", "Verified live; screenshot core-landing."),
    ("/login", "Portal chooser.", "Any visitor", "Continue to a portal", "Verified live; screenshot core-portal-chooser."),
    ("/login/internal", "Internal operations sign-in.", "Internal staff", "Sign in to Internal operations", "Verified live."),
    ("/login/sales", "Sales management sign-in.", "Sales staff", "Sign in to Sales management", "Verified live."),
    ("/login/dealer", "Dealer portal sign-in.", "Dealer user", "Sign in to Dealer portal", "Verified live."),
    ("/unauthorized", "Access denied and portal recovery.", "Signed-in user", "Back to portal / Choose another portal", "Verified by role guards."),
    ("/search", "Global search across records.", "Signed-in user", "Search", "Available — not captured."),
    ("/dealer", "Dealer dashboard.", "Dealer", "Open Catalog or My orders", "Verified live."),
    ("/dealer/catalog", "Catalog checkout.", "Dealer", "Enter quantities", "Current limitation: dealer catalog loader returns an empty list; empty state captured."),
    ("/dealer/orders", "Dealer order history and documents.", "Dealer", "View document / View PDF / Download PDF", "Verified live."),
    ("/internal", "Internal operations dashboard.", "Signed-in internal user", "Open role dashboard", "Verified live through role navigation."),
    ("/internal/admin", "Administrator master-data landing.", "Administrator", "Open master-data controls", "Available — not captured."),
    ("/internal/admin/dealers", "Dealer onboarding.", "Administrator", "Onboard a dealer", "Current limitation: dealer onboarding has no seeded rows in this build."),
    ("/internal/assets", "Assets and maintenance.", "Administrator, Production manager, Inventory manager", "Add asset", "Verified live."),
    ("/internal/attendance", "Attendance register.", "Administrator, Production manager, Inventory manager, Finance", "Mark attendance", "Verified live."),
    ("/internal/audit", "Audit log.", "Administrator", "Review activity", "Verified live."),
    ("/internal/bank", "Bank accounts.", "Administrator, Finance", "Add bank account", "Verified live."),
    ("/internal/bank-statements", "Bank statements.", "Administrator, Finance", "Add entry", "Verified live."),
    ("/internal/communications", "Communication log.", "Administrator, Sales rep, Sales manager, Sales director, Finance", "Record communication", "Available — not captured."),
    ("/internal/credit-notes", "Credit / debit notes.", "Administrator, Finance", "Create note", "Verified live."),
    ("/internal/delivery", "Delivery board.", "Administrator, Logistics", "Confirm delivery", "Current limitation: delivery board loader returns an empty list; empty state captured."),
    ("/internal/delivery-tracking", "Delivery tracking events.", "Administrator, Logistics", "View tracking events", "Available — not captured."),
    ("/internal/demand-forecasts", "Demand forecasts.", "Administrator, Production manager, Inventory manager, Sales manager, Sales director", "Create forecast", "Verified live."),
    ("/internal/departments", "Departments.", "Administrator", "Create department", "Available — not captured."),
    ("/internal/designations", "Designations.", "Administrator", "Create designation", "Available — not captured."),
    ("/internal/discount-schemes", "Discount schemes.", "Administrator, Finance, Sales manager, Sales director", "Create scheme", "Available — not captured."),
    ("/internal/employees", "Employees and HR.", "Administrator, Production manager, Inventory manager, Finance", "Onboard employee", "Verified live."),
    ("/internal/finance/invoices/[id]", "Invoice document detail.", "Administrator, Finance, Dealer", "View PDF / Download PDF", "Verified live."),
    ("/internal/finance", "Finance hub.", "Administrator, Finance", "Download Tally CSV", "Verified live; Current limitation: credit exposure summary returns zeros."),
    ("/internal/inventory", "Inventory and stock ledger.", "Administrator, Production manager, Inventory manager", "Record adjustment", "Verified live."),
    ("/internal/leads", "Lead register.", "Administrator, Sales rep, Sales manager, Sales director", "Add lead", "Verified live."),
    ("/internal/leave", "Leave requests.", "Administrator, Production manager, Inventory manager, Finance", "Apply for leave", "Verified live."),
    ("/internal/modules/[slug]", "Module detail.", "Administrator", "Configure module", "Available — not captured."),
    ("/internal/modules", "Modules hub.", "Administrator", "Open module", "Verified live."),
    ("/internal/notifications", "Notifications.", "Administrator", "Mark notification", "Available — not captured."),
    ("/internal/opportunities", "Opportunity pipeline.", "Administrator, Sales rep, Sales manager, Sales director", "Add opportunity", "Verified live."),
    ("/internal/orders", "Dispatch queue.", "Administrator, Logistics", "Mark dispatched", "Verified live."),
    ("/internal/org-chart", "Organization chart.", "Administrator, Production manager, Inventory manager, QC staff, Logistics, Finance", "View reporting lines", "Available — not captured."),
    ("/internal/payroll", "Payroll runs.", "Administrator, Finance", "Create payroll run", "Verified live."),
    ("/internal/payslips", "Salary slips.", "Administrator, Finance", "Generate salary slips for this run", "Verified live; button shown but not pressed during capture."),
    ("/internal/periods", "Financial periods.", "Administrator, Finance", "Create period", "Verified live."),
    ("/internal/production", "Production runs.", "Administrator, Production manager", "Record production run", "Verified live."),
    ("/internal/purchasing/[id]", "Purchase order detail.", "Administrator, Inventory manager, Production manager, Finance", "View PDF / Download PDF", "Verified live."),
    ("/internal/purchasing", "Purchasing.", "Signed-in internal user", "Raise purchase order / Receive stock", "Verified live."),
    ("/internal/quality", "Quality queue.", "Administrator, QC staff, Production manager", "Record QC verdict", "Verified live."),
    ("/internal/quotations", "Quotation register.", "Administrator, Sales rep, Sales manager, Sales director", "Create quotation", "Verified live."),
    ("/internal/reorder-rules", "Reorder rules.", "Administrator, Inventory manager, Production manager", "Create rule", "Verified live."),
    ("/internal/roles-permissions", "Roles and permissions.", "Administrator", "Edit permission matrix", "Verified live."),
    ("/internal/settings", "Settings and administration.", "Administrator", "Save finance settings / Save module selection", "Verified live."),
    ("/internal/tickets", "Tickets and complaints.", "Administrator, Finance, Sales manager, Sales director, Logistics, Production manager, Inventory manager, QC staff", "Create ticket", "Verified live."),
    ("/internal/users", "Users and roles.", "Administrator", "Add user", "Verified live."),
    ("/internal/visit-reports", "Visit reports.", "Administrator, Sales rep, Sales manager, Sales director", "Record visit", "Available — not captured."),
    ("/sales", "Sales dashboard.", "Sales rep, Sales manager, Sales director", "Open approvals / reports", "Verified live."),
    ("/sales/orders/[id]", "Sales order document.", "Administrator, Sales rep, Sales manager, Sales director, Logistics, Finance, Dealer", "View PDF / Download PDF", "Verified live."),
    ("/sales/orders", "Sales order queue.", "Signed-in sales user", "Approve / Override with remark / Escalate / Reject", "Verified live; Current limitation: no pending director approval is seeded."),
    ("/sales/reports", "Team reporting.", "Signed-in sales user", "Apply range / Download Excel", "Verified live; Current limitation: daily split loader returns empty data."),
    ("/sales/team", "Team and rep coverage.", "Signed-in sales manager", "Reassign a dealer", "Current limitation: team coverage and team dealer data are empty in this build."),
]

assert len(ATLAS) == 57, len(ATLAS)

parts: list[str] = []
parts.append("<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<title>QSA Industries ERP Master Guide</title>\n<style>" + CSS + "</style>\n</head>\n<body>")

parts.append("""
<section class="cover">
  <div class="tile">Q</div>
  <h1>QSA Industries ERP Master Guide</h1>
  <p class="subtitle">An operator playbook for every workflow, screen, role and handoff.</p>
  <p>Scope: all 57 reachable page routes across Internal Operations, Sales Management and the Dealer Portal, with live screenshots and honest current-state notes. Generated 27 November 2026 from the local demo environment.</p>
  <p class="meta">Demo environment: http://localhost:3000 · GSTIN 27AAAAA0000A1Z5 · +91 00000 00000 · info@qsa-industries.in</p>
  <p class="meta">Amounts in generated document examples use Rs. because the bundled Helvetica font does not include the rupee glyph; this guide itself does not create transactional documents.</p>
  <div class="brandline"><p class="meta">Read the quick start, find your role chapter, then use the cross-role handoff map to see what happens next. Screens that are stubbed or empty are labelled <strong>Current limitation</strong> rather than described as working.</p></div>
</section>
""")

toc_parts = ['<nav id="toc">', '<h2 data-outline="toc" data-page-key="toc">Contents</h2>', '<div id="toc-entries">']
for key, label in TOC_ENTRIES:
    toc_parts.append(f'<p><a href="#{key}">{esc(label)}</a> <span class="pageno" data-page-key="{key}">§</span></p>')
toc_parts.append("</div></nav>")
parts.append("".join(toc_parts))

parts.append("""
<section class="chapter" aria-labelledby="quick-start">
""" + sec_head("quick-start", "quick-start", "Quick start") + """
<p class="lead">Use this chapter once, then enter at your own role chapter. Every screen in this guide was reached through the live demo environment with the password Qsa@Demo2026.</p>
""" + heading("h3", "qs-portals", "1.1 Choose the right portal") + """
<ol>
  <li>Open <code>http://localhost:3000/</code> and read the three portal cards on the landing page.</li>
  <li>Choose <strong>Internal operations</strong> for admin, purchasing, inventory, production, quality, finance, logistics and people work.</li>
  <li>Choose <strong>Sales management</strong> for sales representatives, managers and directors.</li>
  <li>Choose <strong>Dealer portal</strong> for dealer users.</li>
</ol>
""" + fig("core-landing") + fig("core-portal-chooser") + """
""" + heading("h3", "qs-signin", "1.2 Sign in and read your navigation") + """
<ol>
  <li>On the portal chooser, select a portal card and continue to its sign-in screen.</li>
  <li>Enter the work email and password. The demo password for every account below is Qsa@Demo2026.</li>
  <li>Press <strong>Sign in to Internal operations</strong>, <strong>Sign in to Sales management</strong> or <strong>Sign in to Dealer portal</strong>.</li>
  <li>Read the left navigation. It is role-scoped, so a screen can exist in the app yet be absent from your menu.</li>
  <li>If you open a guarded URL without the right role, you land on the access-denied page. Use <strong>Back to portal</strong> or <strong>Choose another portal</strong>.</li>
</ol>
""" + fig("core-internal-login") + fig("core-sales-login") + fig("core-dealer-login") + """
""" + heading("h3", "qs-roles", "1.3 Demo accounts and navigation") + """
<div class="role-grid">
  <div><strong>Administrator</strong> — admin@qsa-demo.in; admin@qsa-demo.in sees Dashboard, Purchasing, Quality, Finance, Settings.</div>
  <div><strong>Finance</strong> — finance@qsa-demo.in; sees Dashboard, Finance, Reporting, Purchasing.</div>
  <div><strong>Logistics</strong> — logistics@qsa-demo.in; sees Dashboard, Delivery board, Dispatch queue.</div>
  <div><strong>Quality control / QC staff</strong> — ananya.das@qsa-demo.in; sees Dashboard, Quality, Organization.</div>
  <div><strong>Sales manager</strong> — meera.nair@qsa-demo.in; sees Dashboard, Approvals, Team reporting, Team.</div>
  <div><strong>Sales director</strong> — nadia.kapoor@qsa-demo.in; sees Dashboard, Director queue, Oversight.</div>
  <div><strong>Sales representative</strong> — ravi.menon@qsa-demo.in; uses the sales portal and CRM registers.</div>
  <div><strong>Dealer</strong> — dealer@qsa-demo.in; sees Dashboard, Catalog, My orders.</div>
  <div><strong>Production manager</strong> — operations.production@qsa-demo.in.</div>
  <div><strong>Inventory manager</strong> — operations.inventory@qsa-demo.in.</div>
</div>
""" + fig("core-internal-nav-admin") + fig("core-internal-nav-finance") + fig("core-internal-nav-logistics") + fig("core-internal-nav-qc") + fig("core-sales-nav-manager") + fig("core-sales-nav-director") + fig("core-dealer-nav") + """
""" + heading("h3", "qs-limitations", "1.4 Conventions and honest state notes") + """
<p><strong>Verified live</strong> means the screen was opened in the running app and its control or empty state was checked. <strong>Available — not captured</strong> means the route exists and is guarded correctly but has no figure here. <strong>Current limitation</strong> means the build returns empty or zero data, or the expected action is absent; do not plan work around it.</p>
""" + note("Current limitation examples in this build: the dealer catalog, the delivery board, dealer onboarding, credit exposure and team coverage are stubbed or empty. Each is marked at the point where you would otherwise expect data.", "limit") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="handoff-map">
""" + sec_head("handoff-map", "handoff-map", "Cross-role handoff map") + """
<p class="lead">Use this map when an order or record leaves your desk. The next role and the exact screen are named so work does not stall between portals.</p>
""" + heading("h3", "hm-lead-to-cash", "2.1 Lead to order to cash") + ol([
    "Sales representative records a lead at <code>/internal/leads</code>, an opportunity at <code>/internal/opportunities</code> and a quotation at <code>/internal/quotations</code>.",
    "Sales representative or manager creates a proxy or manual order in <code>/sales/orders</code>.",
    "Sales manager opens a pending order and uses <strong>Approve</strong>, <strong>Override with remark</strong> or <strong>Escalate</strong>.",
    "Sales director reviews escalated work in the Director queue and uses <strong>Approve</strong> or <strong>Reject</strong>.",
    "Logistics opens <code>/internal/orders</code> and presses <strong>Mark dispatched</strong>.",
    "Finance generates the invoice in <code>/internal/finance</code>, records partial payment, and exports <strong>Download Tally CSV</strong>.",
    "Dealer follows the same order in <code>/dealer/orders</code> and opens its document links.",
]) + """
""" + heading("h3", "hm-procure-to-stock", "2.2 Procure to stock") + ol([
    "Purchasing or inventory user raises a purchase order at <code>/internal/purchasing</code> with supplier and line items.",
    "The same role opens the PO detail and can print or download the purchase-order document.",
    "Receiving uses the receive panel to apply incoming quantities against outstanding lines.",
    "Inventory checks <code>/internal/inventory</code> for stock movement and records an adjustment when needed.",
    "Inventory or production reviews reorder rules and demand forecasts before the next purchase cycle.",
]) + """
""" + heading("h3", "hm-produce-to-quality", "2.3 Produce to quality") + ol([
    "Production manager records a run at <code>/internal/production</code>, consuming raw materials and reading the yield.",
    "QC staff opens <code>/internal/quality</code>, selects the pending run and records the verdict.",
    "Production reads the accepted batch and hands finished stock to inventory.",
    "Assets and maintenance are tracked at <code>/internal/assets</code> by admin, production and inventory.",
]) + """
""" + heading("h3", "hm-payroll-to-payslip", "2.4 Payroll to payslip") + ol([
    "People operation: onboard the employee at <code>/internal/employees</code> and record attendance or leave.",
    "Finance opens <code>/internal/payroll</code> and creates a payroll run.",
    "Finance opens the run through <strong>View / generate</strong> at <code>/internal/payslips?run_id=...</code>.",
    "Finance issues salary slips from the run-scoped page; dealer or employee-facing delivery is outside this build.",
]) + note("Generating slips deletes existing slips for that run before recreating them. The guide captures the button but never presses it.", "limit") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="admin">
""" + sec_head("admin", "admin", "Administrator and platform") + """
<p class="lead">The administrator owns identity, access, master data, extended modules and the audit trail. The admin role passes every internal guard, so use the narrowest role for daily work.</p>
""" + heading("h3", "admin-people", "3.1 Users, departments and designations") + ol([
    "Open <code>/internal/users</code> and use the create form to add a staff login, assign a role, and edit existing accounts.",
    "Maintain departments at <code>/internal/departments</code> and designations at <code>/internal/designations</code>.",
    "Check <code>/internal/org-chart</code> for the reporting structure used by approvals and tickets.",
    "Onboard external dealers from <code>/internal/admin/dealers</code>; this screen is admin-only.",
]) + fig("internal-admin-users") + note("Current limitation: dealer onboarding has no seeded rows in this build, so the onboarding list cannot be demonstrated from live data.", "limit") + """
""" + heading("h3", "admin-access", "3.2 Roles and permissions") + ol([
    "Open <code>/internal/roles-permissions</code>.",
    "Read the matrix by designation and column: write, read, edit and NA.",
    "Change a cell only after confirming the designation and the role that will receive the permission.",
    "Use the narrow role to verify that the menu changes as expected after a permission change.",
]) + fig("internal-admin-roles") + """
""" + heading("h3", "admin-modules", "3.3 Modules and settings") + ol([
    "Open <code>/internal/modules</code> to see extended modules grouped into nine categories.",
    "Open a module card at <code>/internal/modules/[slug]</code> to reach its configuration.",
    "Open <code>/internal/settings</code> and use <strong>Save finance settings</strong> for ageing, credit thresholds and the Tally export.",
    "Use <strong>Save module selection</strong> to change which modules are enabled.",
]) + fig("internal-admin-modules") + """
""" + heading("h3", "admin-ops", "3.4 Audit, tickets, notifications and search") + ol([
    "Open <code>/internal/audit</code> to review user, action, time and IP for recent activity.",
    "Open <code>/internal/tickets</code> to read the register and create a ticket routed to an approver.",
    "Open <code>/internal/notifications</code> for notices, and <code>/internal/communications</code> for communication records.",
    "Use <code>/search</code> and press <strong>Search</strong> to find products, users, orders, invoices, purchase orders and tickets.",
]) + fig("internal-audit") + fig("internal-tickets") + """
""" + heading("h3", "admin-limits", "3.5 Assets and current limitations") + ol([
    "Open <code>/internal/assets</code> to see the register and add an asset.",
    "Record maintenance against the asset when the workflow is available in your build.",
]) + fig("internal-assets") + note("Current limitation: admin-only dealer onboarding and some master-data lists have no seeded rows. The screen and its guard are verified; the empty list is not a failed save.", "limit") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="procurement">
""" + sec_head("procurement", "procurement", "Procurement and inventory") + """
<p class="lead">Purchasing creates supplier orders and receives stock; inventory keeps the ledger honest and sets replenishment rules.</p>
""" + heading("h3", "proc-po", "4.1 Raise a purchase order") + ol([
    "Open <code>/internal/purchasing</code> and select the panel that raises a purchase order.",
    "Choose the supplier and add one line per raw material with quantity and rate.",
    "Read the computed order total before saving.",
    "Open <code>/internal/purchasing/[id]</code> from the saved row for the document view.",
]) + fig("internal-purchasing-form") + """
""" + heading("h3", "proc-receive", "4.2 Receive against a purchase order") + ol([
    "In <code>/internal/purchasing</code>, open the receive panel.",
    "Select the purchase order from the register.",
    "Read the outstanding lines and enter only the quantity that physically arrived.",
    "Save the receipt and confirm the stock movement in <code>/internal/inventory</code>.",
]) + fig("internal-purchasing-receive") + """
""" + heading("h3", "proc-stock", "4.3 Stock ledger and adjustments") + ol([
    "Open <code>/internal/inventory</code> and read the stock ledger.",
    "Open the record-adjustment panel when a physical count differs from the system.",
    "Enter the product, quantity and reason, then save the adjustment.",
    "Open the purchase order detail to use <strong>View PDF</strong> or <strong>Download PDF</strong> when a supplier copy is needed.",
]) + fig("internal-inventory") + """
""" + heading("h3", "proc-planning", "4.4 Reorder rules and demand forecasts") + ol([
    "Open <code>/internal/reorder-rules</code> and create a rule with the product, threshold and replenishment quantity.",
    "Open <code>/internal/demand-forecasts</code> and add a product and period forecast.",
    "Use the forecast with reorder rules when planning the next purchase cycle.",
]) + fig("internal-reorder") + fig("internal-forecast") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="production">
""" + sec_head("production", "production", "Production and quality") + """
<p class="lead">Production records batches and material consumption; quality clears the batch before it moves on.</p>
""" + heading("h3", "prod-run", "5.1 Record a production run") + ol([
    "Open <code>/internal/production</code> as a production manager or administrator.",
    "Fill the run form with the output product and batch details.",
    "Add raw-material consumption lines against the available stock.",
    "Save the run and read the yield report before handing the batch to QC.",
]) + fig("internal-production") + """
""" + heading("h3", "prod-qc", "5.2 Record a QC verdict") + ol([
    "Open <code>/internal/quality</code> as QC staff, a production manager or administrator.",
    "Select the pending production run from the queue.",
    "Open the <strong>Record QC verdict</strong> form and enter the verdict for that run.",
    "Save the verdict; accepted batches move forward, rejected batches stay in the quality queue.",
]) + fig("internal-quality") + """
""" + heading("h3", "prod-assets", "5.3 Assets and maintenance") + ol([
    "Open <code>/internal/assets</code> from the administrator or production navigation.",
    "Review the asset register and add an asset when a new machine enters service.",
    "Record maintenance work against the asset record.",
]) + note("Assets are shared with the administrator chapter; the same live figure is used there.", "note") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="sales">
""" + sec_head("sales", "sales", "Sales management") + """
<p class="lead">The sales portal covers orders from creation through director decision, plus team reporting and CRM registers.</p>
""" + heading("h3", "sales-dashboard", "6.1 Dashboard") + ol([
    "Sign in to Sales management and land on <code>/sales</code>.",
    "Read the role-scoped pipeline, credit exposure and recent order activity.",
    "Use Approvals, Team reporting or Team from the navigation to continue.",
]) + fig("sales-dashboard") + """
""" + heading("h3", "sales-orders", "6.2 Order queue and document links") + ol([
    "Open <code>/sales/orders</code> and find the order by number, dealer or status.",
    "Expand a row to see <strong>View document</strong>, <strong>View PDF</strong> and <strong>Download PDF</strong>.",
    "Open <code>/sales/orders/[id]</code> for the full document and its print/download actions.",
]) + fig("sales-order-detail") + """
""" + heading("h3", "sales-approvals", "6.3 Manager actions") + ol([
    "As a sales manager, open a pending order in <code>/sales/orders</code>.",
    "Choose <strong>Approve</strong> when credit is acceptable.",
    "Choose <strong>Override with remark</strong> and record the reason when you accept a credit exception.",
    "Choose <strong>Escalate</strong> when a director decision is required.",
]) + fig("sales-orders-actions") + """
""" + heading("h3", "sales-reports", "6.4 Reporting and Excel export") + ol([
    "Open <code>/sales/reports</code> and set <strong>Report from</strong> and <strong>Report to</strong> using the date fields.",
    "Press <strong>Apply range</strong> to scope the report.",
    "Press <strong>Download Excel</strong> for the export.",
]) + fig("sales-reports") + note("Current limitation: the sales daily split loader returns empty data in this build. The range controls and Excel export are verified; the daily split chart is not.", "limit") + """
""" + heading("h3", "sales-team", "6.5 Team and reassignment") + ol([
    "Open <code>/sales/team</code> as a sales manager.",
    "When active reps are attached, use <strong>Reassign a dealer</strong> to move a dealer between reps.",
    "Read the empty-team message when no rep is available; do not invent a reassignment.",
]) + fig("sales-team") + note("Current limitation: team coverage and the team dealer list return empty data in the seeded build, so the move-to selector is absent.", "limit") + """
""" + heading("h3", "sales-crm", "6.6 Leads, opportunities and quotations") + ol([
    "Open <code>/internal/leads</code> and use the add-lead form to record a new lead.",
    "Open <code>/internal/opportunities</code> and add an opportunity with stage and value.",
    "Open <code>/internal/quotations</code> and create a quotation for the opportunity.",
    "Record visits at <code>/internal/visit-reports</code> and communications at <code>/internal/communications</code> when those roles are available.",
]) + fig("crm-leads") + fig("crm-opportunities") + fig("crm-quotations") + note("There is no lead-to-opportunity conversion action in the lead screen and no quote-to-order action in the quotation screen in this build.", "limit") + """
""" + heading("h3", "sales-limits", "6.7 Director decision and current limitations") + ol([
    "Open <code>/sales/orders</code> with the sales director account to see the Director queue.",
    "When an escalated order exists, use <strong>Approve</strong> or <strong>Reject</strong> from the order actions.",
    "If the queue is empty, record the state instead of assuming an approval happened.",
]) + fig("sales-orders-queue") + note("Current limitation: no seeded order is in Pending director approval, so the director decision state cannot be shown from live data. The role guard and empty queue are verified.", "limit") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="dealer">
""" + sec_head("dealer", "dealer", "Dealer portal") + """
<p class="lead">The dealer portal is for checking standing, tracking orders and opening document links. Catalog checkout is not available in this build.</p>
""" + heading("h3", "dealer-dashboard", "7.1 Dealer dashboard") + ol([
    "Sign in to the Dealer portal with dealer@qsa-demo.in.",
    "Read the order status, open orders and catalog entry point on <code>/dealer</code>.",
    "Use <strong>Catalog</strong> or <strong>My orders</strong> from the navigation.",
]) + fig("dealer-dashboard") + """
""" + heading("h3", "dealer-catalog", "7.2 Catalog and checkout") + ol([
    "Open <code>/dealer/catalog</code>.",
    "If products are available, enter quantities and continue to checkout.",
    "If the empty state appears, stop and contact internal operations; there is no checkout form to complete.",
]) + fig("dealer-catalog-empty") + note("Current limitation: the dealer catalog loader returns an empty list, so live product selection and checkout are not available in this build.", "limit") + """
""" + heading("h3", "dealer-orders", "7.3 Order history and documents") + ol([
    "Open <code>/dealer/orders</code> and expand an order row.",
    "Read the status badges, lines and totals.",
    "Use <strong>View document</strong>, <strong>View PDF</strong> or <strong>Download PDF</strong> where links are shown.",
]) + fig("dealer-orders") + note("Current limitation: dealer credit and ledger helpers return zero values and an empty list respectively; do not treat them as a statement of account in this build.", "limit") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="logistics">
""" + sec_head("logistics", "logistics", "Logistics and delivery") + """
<p class="lead">Logistics moves an approved sales order to dispatched, then confirms delivery and reviews tracking events.</p>
""" + heading("h3", "log-dispatch", "8.1 Dispatch queue") + ol([
    "Open <code>/internal/orders</code> from the Dispatch queue navigation.",
    "Find an approved order in the queue.",
    "Press <strong>Mark dispatched</strong> and confirm the order moves out of the approved state.",
]) + fig("logistics-dispatch") + """
""" + heading("h3", "log-delivery", "8.2 Delivery board and tracking") + ol([
    "Open <code>/internal/delivery</code> from the Delivery board navigation.",
    "When a consignment is waiting, record its delivery confirmation.",
    "Open <code>/internal/delivery-tracking</code> to review the event trail.",
]) + fig("logistics-delivery-empty") + note("Current limitation: the delivery board loader returns an empty list, so in-transit and delivered consignments cannot be confirmed from this build.", "limit") + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="finance">
""" + sec_head("finance", "finance", "Finance and accounting") + """
<p class="lead">Finance owns invoices, payments, credit and debit notes, bank data, payroll runs and the Tally export.</p>
""" + heading("h3", "fin-hub", "9.1 Finance hub") + ol([
    "Open <code>/internal/finance</code> as finance or administrator.",
    "Read the dispatch-to-invoice queue, ageing buckets, expense totals and credit position.",
    "Use <strong>Invoice register</strong> to find a document and <strong>Download Tally CSV</strong> for the accounting export.",
]) + fig("finance-hub") + note("Current limitation: the credit exposure summary returns zeros in this build. The register, ageing and expense panels are verified.", "limit") + """
""" + heading("h3", "fin-invoices", "9.2 Invoice register and payments") + ol([
    "In the invoice register, search by invoice number, dealer or amount using the RecordPicker field.",
    "Expand an invoice row to reveal its document links and payment form.",
    "To record a partial payment, fill <strong>Amount</strong> and <strong>Reference</strong>, then press <strong>Record</strong>.",
    "Open <strong>View document</strong> to inspect GST line items and totals at <code>/internal/finance/invoices/[id]</code>.",
]) + fig("finance-invoice-register") + fig("finance-invoice-detail") + note("The guide captures the expanded payment form but does not submit a payment, so no invoice state changes.", "note") + """
""" + heading("h3", "fin-notes", "9.3 Credit and debit notes") + ol([
    "Open <code>/internal/credit-notes</code>.",
    "Read the note register and its document links.",
    "Use <strong>Create note</strong> for a credit or debit adjustment and choose the correct display type.",
]) + fig("finance-credit-notes") + """
""" + heading("h3", "fin-payroll", "9.4 Payroll and salary slips") + ol([
    "Open <code>/internal/payroll</code> and use <strong>Create payroll run</strong> when a new run is needed.",
    "Open an existing run with <strong>View / generate</strong> to reach <code>/internal/payslips?run_id=...</code>.",
    "Review the slips attached to that run.",
    "Use <strong>Generate salary slips for this run</strong> only when you intend to replace the existing slips.",
]) + fig("finance-payroll") + fig("finance-payslips") + note("Generating a run deletes its existing payslips before recreating them. The screenshot shows the button but it was not pressed.", "limit") + """
""" + heading("h3", "fin-bank", "9.5 Bank accounts and statements") + ol([
    "Open <code>/internal/bank</code> and use <strong>Add bank account</strong> to register a new account.",
    "Open <code>/internal/bank-statements</code> and use <strong>Add entry</strong> to record a reconciliation line.",
    "Match statement entries to invoice payments before closing a period.",
]) + fig("finance-bank") + fig("finance-bank-statements") + """
""" + heading("h3", "fin-periods", "9.6 Financial periods") + ol([
    "Open <code>/internal/periods</code>.",
    "Read the period register and its close flag.",
    "Use <strong>Create period</strong> to open a new accounting window.",
]) + fig("finance-periods") + """
""" + heading("h3", "fin-settings", "9.7 Settings and finance controls") + ol([
    "Switch to the administrator account and open <code>/internal/settings</code>.",
    "Adjust ageing and credit thresholds, Tally export settings and portal links.",
    "Press <strong>Save finance settings</strong>.",
    "Press <strong>Save module selection</strong> if the available modules change.",
]) + fig("finance-settings") + note("Settings is admin-only even though it carries finance controls. Finance users cannot reach this URL directly.", "note") + """
""" + heading("h3", "fin-limits", "9.8 Current limitations") + ol([
    "Treat the credit exposure panel as a placeholder until its loader is implemented.",
    "Do not infer a dealer statement from dealer credit or ledger helpers in this build.",
    "Confirm bank and period work with your finance lead before closing a period.",
]) + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="people">
""" + sec_head("people", "people", "People operations") + """
<p class="lead">People records feed attendance, leave, payroll and salary slips. The screens are shared by administrator, finance, production and inventory roles.</p>
""" + heading("h3", "people-employees", "10.1 Onboard an employee") + ol([
    "Open <code>/internal/employees</code>.",
    "Read the employee register and open the onboarding form.",
    "Fill the employee identity, designation, department and joining details, then press <strong>Onboard employee</strong> when the record is complete.",
]) + fig("people-employees") + """
""" + heading("h3", "people-attendance", "10.2 Mark attendance") + ol([
    "Open <code>/internal/attendance</code>.",
    "Read the daily attendance register.",
    "Use <strong>Mark attendance</strong> with the employee, date and status, then save.",
]) + fig("people-attendance") + """
""" + heading("h3", "people-leave", "10.3 Leave requests") + ol([
    "Open <code>/internal/leave</code>.",
    "Read the leave register and its current requests.",
    "Use <strong>Apply for leave</strong> with the employee, dates and leave type.",
    "Hand approved leave data to finance before the payroll run.",
]) + fig("people-leave") + """
""" + heading("h3", "people-limits", "10.4 Current limitations") + ol([
    "The guide captures the forms before submission; no employee, attendance or leave record was created during capture.",
    "Payroll and payslip generation are described in the finance chapter because finance owns those screens.",
]) + """
</section>
""")

parts.append("""
<section class="chapter" aria-labelledby="documents">
""" + sec_head("documents", "documents", "Document and PDF workflow") + """
<p class="lead">Purchase orders, sales orders, invoices and notes share one printable document pipeline. Use the same links from every portal.</p>
""" + heading("h3", "doc-links", "11.1 View and download links") + """
<p>View PDF uses inline response.</p>
<p>Download PDF uses ?download=1 and attachment response.</p>
<ol>
  <li>Open a record with a document link: a purchase order, a sales order, an invoice or a note.</li>
  <li>Press <strong>View PDF</strong> to inspect the document in the browser response.</li>
  <li>Press <strong>Download PDF</strong> to save the generated file.</li>
  <li>Use <strong>View document</strong> first when you need to check the stored fields before printing.</li>
</ol>
""" + fig("internal-po-detail") + """
<p class="small">The sales order document figure appears in section 6.2; the invoice detail figure appears in section 9.2.</p>
""" + heading("h3", "doc-auth", "11.2 Authentication and errors") + ol([
    "Sign in before requesting a document; an unauthenticated request returns 401 JSON.",
    "A missing, invalid or forbidden document returns 404 rather than a readable PDF.",
    "Successful responses use <code>application/pdf</code>, <code>Cache-Control: no-store</code>, and inline or attachment disposition as described above.",
]) + """
""" + heading("h3", "doc-types", "11.3 Allowed document types") + """
<p>Allowed types: purchase-order, sales-order, invoice, credit-note.</p>
<ol>
  <li>Use <code>purchase-order</code> from <code>/internal/purchasing/[id]</code>.</li>
  <li>Use <code>sales-order</code> from <code>/sales/orders/[id]</code> or the dealer order list.</li>
  <li>Use <code>invoice</code> from the finance hub, invoice register or invoice detail.</li>
  <li>Use <code>credit-note</code> for both credit notes and the debit-note display case.</li>
</ol>
""" + """
""" + heading("h3", "doc-debit", "11.4 Debit-note exception") + """
<p>Debit notes use the credit-note URL type but display Debit Note and filename debit-note-&lt;note_number&gt;.pdf.</p>
<ol>
  <li>Create the adjustment in <code>/internal/credit-notes</code> and choose the debit display.</li>
  <li>Expect the URL to remain <code>credit-note</code> while the heading reads Debit Note.</li>
  <li>Expect the downloaded filename to begin <code>debit-note-</code> and end <code>.pdf</code>.</li>
</ol>
""" + """
""" + heading("h3", "doc-workflow", "11.5 Document header contract") + ol([
    "The green Q tile and QSA Industries name identify the document.",
    "GSTIN is shown as 27AAAAA0000A1Z5.",
    "Contact details are +91 00000 00000 and info@qsa-industries.in.",
    "Amounts in the generated document use Rs. because bundled Helvetica does not contain the rupee glyph.",
]) + """
</section>
""")

atlas_rows = []
for url, purpose, roles, action, state in ATLAS:
    atlas_rows.append(
        f'<tr data-route="{esc(url)}"><td><code>{esc(url)}</code></td><td>{esc(purpose)}</td>'
        f'<td>{esc(roles)}</td><td>{esc(action)}</td><td>{esc(state)}</td></tr>'
    )
parts.append("""
<section class="chapter" aria-labelledby="appendix-a">
""" + sec_head("appendix-a", "appendix-a", "Appendix A — screen atlas") + """
<p class="lead">One row for every reachable <code>page.tsx</code> route. Dynamic segments are shown literally as <code>[id]</code> or <code>[slug]</code>.</p>
<table><thead><tr><th>URL</th><th>Purpose</th><th>Roles</th><th>Primary action</th><th>Current state</th></tr></thead><tbody>
""" + "".join(atlas_rows) + """
</tbody></table>
</section>
""")

index_items = []
for term, key in sorted(INDEX_TERMS.items(), key=lambda item: (item[0].lower(), item[0])):
    index_items.append(
        f'<li class="index-term"><a href="#{key}">{esc(term)}</a> '
        f'<span class="pageno" data-page-key="{key}">§</span></li>'
    )
parts.append("""
<section class="chapter" aria-labelledby="appendix-b">
""" + sec_head("appendix-b", "appendix-b", "Appendix B — index") + """
<p class="lead">Terms are alphabetical. The placeholder page number is replaced with the verified PDF page in the second render pass.</p>
<ul class="index-list">
""" + "".join(index_items) + """
</ul>
</section>
""")

glossary_items = "".join(f"<dt>{esc(term)}</dt><dd>{esc(body)}</dd>" for term, body in GLOSSARY)
parts.append("""
<section class="chapter" aria-labelledby="appendix-c">
""" + sec_head("appendix-c", "appendix-c", "Appendix C — glossary") + """
<p class="lead">Terms and status values exactly as they appear in the application or this playbook.</p>
<dl class="glossary">
""" + glossary_items + """
</dl>
</section>
</body>
</html>
""")

if len(USED_SHOTS) != len(SHOTS):
    missing = sorted(set(SHOTS) - set(USED_SHOTS))
    raise AssertionError(f"unused screenshots: {missing}")

OUT.write_text("".join(parts), encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)} ({len(parts)} parts, {len(USED_SHOTS)} figures, {len(ATLAS)} atlas rows, {len(INDEX_TERMS)} index terms, {len(GLOSSARY)} glossary terms)")
