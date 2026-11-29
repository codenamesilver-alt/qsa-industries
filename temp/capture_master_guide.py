from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

from playwright.sync_api import Page, Playwright, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "http://localhost:3000"
MANIFEST = ROOT / "temp" / "master-guide-manifest.json"
SHOT_DIR = ROOT / "temp" / "master-guide-shots"
PASSWORD = os.environ.get("QSA_DEMO_PASSWORD", "Qsa@Demo2026")

PORTALS: dict[str, dict[str, str]] = {
    "internal": {"title": "Internal operations", "destination": "/internal"},
    "sales": {"title": "Sales management", "destination": "/sales"},
    "dealer": {"title": "Dealer portal", "destination": "/dealer"},
}

ROLE_EXPECTATIONS: dict[str, dict[str, Any]] = {
    "admin@qsa-demo.in": {
        "portal": "internal",
        "labels": ["Dashboard", "Purchasing", "Quality", "Finance", "Settings"],
    },
    "finance@qsa-demo.in": {
        "portal": "internal",
        "labels": ["Dashboard", "Finance", "Reporting", "Purchasing"],
    },
    "logistics@qsa-demo.in": {
        "portal": "internal",
        "labels": ["Dashboard", "Delivery board", "Dispatch queue"],
    },
    "ananya.das@qsa-demo.in": {
        "portal": "internal",
        "labels": ["Dashboard", "Quality", "Organization"],
    },
    "meera.nair@qsa-demo.in": {
        "portal": "sales",
        "labels": ["Dashboard", "Approvals", "Team reporting", "Team"],
    },
    "nadia.kapoor@qsa-demo.in": {
        "portal": "sales",
        "labels": ["Dashboard", "Director queue", "Oversight"],
    },
    "dealer@qsa-demo.in": {
        "portal": "dealer",
        "labels": ["Dashboard", "Catalog", "My orders"],
    },
}


def load_manifest() -> dict[str, Any]:
    if not MANIFEST.exists():
        return {"screenshots": []}
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if not isinstance(data.get("screenshots"), list):
        data["screenshots"] = []
    return data


def save_manifest(data: dict[str, Any]) -> None:
    MANIFEST.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def browser_page(p: Playwright) -> Page:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(
        viewport={"width": 1600, "height": 1000},
        device_scale_factor=1,
    )
    return context.new_page()


def screenshot_page(page: Page, name: str, caption: str, section: str) -> None:
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    page.wait_for_load_state("networkidle")
    relative = f"temp/master-guide-shots/{name}.png"
    page.screenshot(path=str(ROOT / relative), full_page=True)
    entry = {
        "id": name.replace("_", "-"),
        "file": relative,
        "caption": caption,
        "section": section,
    }
    data = load_manifest()
    entries = data["screenshots"]
    for index, existing in enumerate(entries):
        if existing.get("id") == entry["id"]:
            entries[index] = entry
            break
    else:
        entries.append(entry)
    save_manifest(data)


def login(page: Page, email: str, portal: str) -> None:
    config = PORTALS[portal]
    expectation = ROLE_EXPECTATIONS.get(email)
    page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
    page.locator(f'a[href="/login/{portal}"]').first.click()
    page.wait_for_url(f"**/login/{portal}")
    page.get_by_label("Work email").fill(email)
    page.get_by_label("Password").fill(PASSWORD)
    page.get_by_role("button", name=f"Sign in to {config['title']}").click()
    page.wait_for_url(f"**{config['destination']}**", timeout=30_000)
    page.wait_for_load_state("networkidle")
    if expectation:
        for label in expectation["labels"]:
            link = page.get_by_role("link", name=label, exact=True).first
            if not link.is_visible():
                raise AssertionError(f"Nav label not visible for {email}: {label}")


def capture_core(page: Page) -> None:
    page.goto(BASE_URL, wait_until="domcontentloaded")
    screenshot_page(page, "core_landing", "QSA Industries landing page and portal entry point.", "quick-start")

    page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
    screenshot_page(page, "core_portal_chooser", "Portal chooser: internal operations, sales management, and dealer portal.", "quick-start")

    for portal in ("internal", "sales", "dealer"):
        page.goto(f"{BASE_URL}/login/{portal}", wait_until="domcontentloaded")
        screenshot_page(
            page,
            f"core_{portal}_login",
            f"{PORTALS[portal]['title']} sign-in screen before credentials are entered.",
            "quick-start",
        )

    role_captures = [
        ("admin@qsa-demo.in", "core_internal_nav_admin", "Administrator", "quick-start"),
        ("finance@qsa-demo.in", "core_internal_nav_finance", "Finance", "quick-start"),
        ("logistics@qsa-demo.in", "core_internal_nav_logistics", "Logistics", "quick-start"),
        ("ananya.das@qsa-demo.in", "core_internal_nav_qc", "Quality control", "quick-start"),
        ("meera.nair@qsa-demo.in", "core_sales_nav_manager", "Sales manager", "quick-start"),
        ("nadia.kapoor@qsa-demo.in", "core_sales_nav_director", "Sales director", "quick-start"),
        ("dealer@qsa-demo.in", "core_dealer_nav", "Dealer", "quick-start"),
    ]
    for email, name, role_label, section in role_captures:
        login(page, email, ROLE_EXPECTATIONS[email]["portal"])
        screenshot_page(
            page,
            name,
            f"Signed-in navigation available to the {role_label} role.",
            section,
        )


def require_visible(page: Page, text: str) -> None:
    """Fail loudly when a screen is not in the state the guide will describe."""
    locator = page.get_by_text(text, exact=False).first
    if not locator.is_visible():
        raise AssertionError(f"Expected visible text not found: {text}")


def open_panel(page: Page, path: str, panel_id: str) -> None:
    page.goto(f"{BASE_URL}{path}?open={panel_id}", wait_until="domcontentloaded")
    panel = page.locator(f"#panel-{panel_id}")
    if not panel.is_visible():
        raise AssertionError(f"Panel did not open: {path} ?open={panel_id}")


def capture_internal(page: Page) -> None:
    login(page, "admin@qsa-demo.in", "internal")

    # Admin / platform.
    page.goto(f"{BASE_URL}/internal/users", wait_until="domcontentloaded")
    require_visible(page, "Create a staff login")
    require_visible(page, "Create the login")
    screenshot_page(page, "internal_admin_users", "Users and roles: create a staff login, assign a role, and edit existing accounts.", "role-admin")

    page.goto(f"{BASE_URL}/internal/roles-permissions", wait_until="domcontentloaded")
    require_visible(page, "Save permissions")
    screenshot_page(page, "internal_admin_roles", "Roles and permissions: permission matrix by designation with write/read/edit/delete/NA choices.", "role-admin")

    page.goto(f"{BASE_URL}/internal/modules", wait_until="domcontentloaded")
    require_visible(page, "Master Data")
    require_visible(page, "Platform / Admin")
    screenshot_page(page, "internal_admin_modules", "Modules hub: extended modules grouped into nine categories.", "role-admin")

    page.goto(f"{BASE_URL}/internal/audit", wait_until="domcontentloaded")
    require_visible(page, "Recent activity")
    screenshot_page(page, "internal_audit", "Audit log: recent activity with user, action, time and IP.", "role-admin")

    page.goto(f"{BASE_URL}/internal/tickets", wait_until="domcontentloaded")
    require_visible(page, "Raise a ticket")
    screenshot_page(page, "internal_tickets", "Tickets and complaints: register and the form that routes a new ticket to an approver.", "role-admin")

    # Procurement and inventory.
    open_panel(page, "/internal/purchasing", "raise")
    form = page.locator("#panel-raise form")
    require_visible(page, "Order total")
    form.get_by_role("button", name="Add line").click()
    form.get_by_label("Supplier", exact=True).fill("Demo Supplier")
    selects = form.locator("select")
    selects.nth(0).select_option(index=0)
    selects.nth(1).select_option(index=1)
    quantities = form.get_by_label("Quantity")
    quantities.nth(0).fill("10")
    quantities.nth(1).fill("20")
    prices = form.get_by_label("Unit price")
    prices.nth(0).fill("12.50")
    prices.nth(1).fill("8.00")
    require_visible(page, "Order total")
    if not form.get_by_text("₹285", exact=False).first.is_visible():
        raise AssertionError("Computed purchase order total did not render as ₹285")
    screenshot_page(page, "internal_purchasing_form", "Raise purchase order: two raw-material lines and the computed order total.", "role-procurement")

    open_panel(page, "/internal/purchasing", "receive")
    require_visible(page, "Receive against purchase order")
    first_row = page.locator("#panel-receive ul li button").first
    if not first_row.is_visible():
        raise AssertionError("No purchase order is waiting to be received")
    first_row.click()
    require_visible(page, "Receive now")
    screenshot_page(page, "internal_purchasing_receive", "Receive against purchase order: one selected order with outstanding lines.", "role-procurement")

    open_panel(page, "/internal/purchasing", "register")
    po_link = page.locator('a[href^="/internal/purchasing/"]').first
    po_href = po_link.get_attribute("href")
    if not po_href:
        raise AssertionError("No purchase order detail link found in the register")
    page.goto(f"{BASE_URL}{po_href}", wait_until="domcontentloaded")
    require_visible(page, "View PDF")
    require_visible(page, "Download PDF")
    screenshot_page(page, "internal_po_detail", "Purchase order detail with View PDF and Download PDF actions.", "documents")

    open_panel(page, "/internal/inventory", "adjust")
    require_visible(page, "Record adjustment")
    screenshot_page(page, "internal_inventory", "Inventory: stock ledger and the record adjustment panel.", "role-procurement")

    page.goto(f"{BASE_URL}/internal/reorder-rules", wait_until="domcontentloaded")
    require_visible(page, "Add reorder rule")
    screenshot_page(page, "internal_reorder", "Reorder rules: configure automatic low-stock replenishment.", "role-procurement")

    page.goto(f"{BASE_URL}/internal/demand-forecasts", wait_until="domcontentloaded")
    require_visible(page, "Add forecast")
    screenshot_page(page, "internal_forecast", "Demand forecasts: product and period forecast register.", "role-procurement")

    # Production, quality and assets.
    page.goto(f"{BASE_URL}/internal/production", wait_until="domcontentloaded")
    require_visible(page, "Record production run")
    screenshot_page(page, "internal_production", "Production: record a run, consume raw materials, and read the yield report.", "role-production")

    page.goto(f"{BASE_URL}/internal/quality", wait_until="domcontentloaded")
    require_visible(page, "Record QC verdict")
    run_select = page.locator("select").first
    pending_value = ""
    for option in run_select.locator("option").all():
        if option.inner_text().strip().lower().endswith("pending"):
            pending_value = option.get_attribute("value") or ""
            break
    if not pending_value:
        raise AssertionError("No pending production run available for the QC screenshot")
    run_select.select_option(pending_value)
    require_visible(page, "Record verdict")
    screenshot_page(page, "internal_quality", "Quality: a pending production run selected in the Record QC verdict form.", "role-production")

    page.goto(f"{BASE_URL}/internal/assets", wait_until="domcontentloaded")
    require_visible(page, "Add asset")
    screenshot_page(page, "internal_assets", "Assets and maintenance: asset register and add-asset form.", "role-admin")


def open_record_by_text(page: Page, placeholder: str, query: str, reject: str = "") -> None:
    """Search a RecordPicker and open the first matching disclosure row."""
    # App Router handlers attach after DOMContentLoaded; interact only once the
    # client component has had a beat to hydrate.
    page.wait_for_timeout(750)
    page.get_by_placeholder(placeholder).fill(query)
    # App Router hydration can finish just after the controlled input first
    # filters. Give the client handler a beat before clicking a disclosure row.
    page.wait_for_timeout(750)
    matches = page.locator("ul li button[aria-expanded]").filter(has_text=query)
    for index in range(matches.count()):
        row = matches.nth(index)
        text = row.inner_text()
        if reject and reject.lower() in text.lower():
            continue
        row.click()
        # The picker re-renders after a click, so assert through a fresh locator
        # rather than reusing the node that was just replaced.
        opened = page.locator("ul li button[aria-expanded='true']").filter(has_text=query)
        if not opened.count():
            raise AssertionError(f"Record row did not open: {text}")
        return
    raise AssertionError(f"No record row matched {query!r} (reject {reject!r})")


def capture_sales(page: Page) -> None:
    login(page, "meera.nair@qsa-demo.in", "sales")
    page.goto(f"{BASE_URL}/sales", wait_until="domcontentloaded")
    require_visible(page, "Move every account.")
    screenshot_page(page, "sales_dashboard", "Sales dashboard: role-scoped pipeline, exposure and recent order activity.", "role-sales")

    page.goto(f"{BASE_URL}/sales/orders", wait_until="domcontentloaded")
    open_record_by_text(page, "Search orders by dealer, status or product", "Pending", "Pending director approval")
    for label in ("Approve", "Override with remark", "Escalate"):
        require_visible(page, label)
    screenshot_page(page, "sales_orders_actions", "Order queue: a pending order opened to show approve, credit override and escalation actions.", "role-sales")

    document_link = page.locator('a[href^="/sales/orders/"]').filter(has_text="View document").first
    href = document_link.get_attribute("href")
    if not href:
        raise AssertionError("No sales order document link found in the opened row")
    page.goto(f"{BASE_URL}{href}", wait_until="domcontentloaded")
    require_visible(page, "View PDF")
    require_visible(page, "Download PDF")
    screenshot_page(page, "sales_order_detail", "Sales order document with View PDF and Download PDF actions.", "documents")

    page.goto(f"{BASE_URL}/sales/reports?from=2026-01-01&to=2026-12-31", wait_until="domcontentloaded")
    require_visible(page, "Download Excel")
    if page.locator("#report-from").input_value() != "2026-01-01":
        raise AssertionError("Report from-date was not applied")
    screenshot_page(page, "sales_reports", "Sales reports with an explicit 2026 date range applied and the Excel export control visible.", "role-sales")

    page.goto(f"{BASE_URL}/sales/team", wait_until="domcontentloaded")
    require_visible(page, "Reassign a dealer")
    if page.get_by_text("Move to", exact=False).first.is_visible():
        team_caption = "Sales team: reassign a dealer between reps and read coverage by rep."
    else:
        team_caption = (
            "Current limitation: no active sales reps are attached to the manager's team in the "
            "seeded data, so the dealer reassignment form is replaced by an empty-team message."
        )
    screenshot_page(page, "sales_team", team_caption, "role-sales")

    # The seeded book has no order in pending_director_approval, so the director
    # decision buttons cannot be shown from live data. Record the empty state rather
    # than pretending the action exists.
    login(page, "nadia.kapoor@qsa-demo.in", "sales")
    page.goto(f"{BASE_URL}/sales/orders", wait_until="domcontentloaded")
    page.get_by_placeholder("Search orders by dealer, status or product").fill("Pending director approval")
    page.wait_for_timeout(750)
    director_rows = page.locator("ul li button[aria-expanded]").filter(has_text="Pending director approval")
    if director_rows.count() == 0:
        caption = (
            "Current limitation: no seeded order is in Pending director approval, so the director "
            "decision state cannot be shown from live data; this is the empty director queue."
        )
    else:
        open_record_by_text(page, "Search orders by dealer, status or product", "Pending director approval")
        require_visible(page, "Reject")
        caption = "Director queue: approve or reject an order escalated past the manager approval limit."
    screenshot_page(page, "sales_orders_queue", caption, "role-sales")

    login(page, "dealer@qsa-demo.in", "dealer")
    page.goto(f"{BASE_URL}/dealer", wait_until="domcontentloaded")
    require_visible(page, "Order with clarity.")
    require_visible(page, "Account standing")
    screenshot_page(page, "dealer_dashboard", "Dealer dashboard: order status, open orders and catalog entry point.", "role-dealer")

    page.goto(f"{BASE_URL}/dealer/catalog", wait_until="domcontentloaded")
    require_visible(page, "No sellable products are available.")
    screenshot_page(
        page,
        "dealer_catalog_empty",
        "Current limitation: the dealer catalog loader returns an empty list, so the live product catalog and checkout form are not available in this build.",
        "role-dealer",
    )

    page.goto(f"{BASE_URL}/dealer/orders", wait_until="domcontentloaded")
    open_record_by_text(page, "Search orders by reference, status or product", "Order")
    require_visible(page, "View PDF")
    require_visible(page, "Download PDF")
    screenshot_page(page, "dealer_orders", "Dealer order history: one expanded order with status badges, lines and document links.", "role-dealer")

    login(page, "logistics@qsa-demo.in", "internal")
    page.goto(f"{BASE_URL}/internal/orders", wait_until="domcontentloaded")
    require_visible(page, "Ready to dispatch")
    require_visible(page, "Mark dispatched")
    screenshot_page(page, "logistics_dispatch", "Dispatch queue: an approved order with the Mark dispatched action.", "role-logistics")

    page.goto(f"{BASE_URL}/internal/delivery", wait_until="domcontentloaded")
    require_visible(page, "No consignment is waiting on a delivery confirmation.")
    screenshot_page(
        page,
        "logistics_delivery_empty",
        "Current limitation: the delivery-board loader returns an empty list, so in-transit and delivered consignments cannot be confirmed from this build.",
        "role-logistics",
    )

    login(page, "admin@qsa-demo.in", "internal")
    page.goto(f"{BASE_URL}/internal/leads", wait_until="domcontentloaded")
    require_visible(page, "Lead register")
    require_visible(page, "Add lead")
    screenshot_page(page, "crm_leads", "Lead register and add-lead form. There is no lead-to-opportunity conversion action in this screen.", "crm")

    page.goto(f"{BASE_URL}/internal/opportunities", wait_until="domcontentloaded")
    require_visible(page, "Opportunity pipeline")
    require_visible(page, "Add opportunity")
    screenshot_page(page, "crm_opportunities", "Opportunity pipeline and add-opportunity form.", "crm")

    page.goto(f"{BASE_URL}/internal/quotations", wait_until="domcontentloaded")
    require_visible(page, "Quotation register")
    require_visible(page, "Create quotation")
    screenshot_page(page, "crm_quotations", "Quotation register and create-quotation form. There is no quote-to-order action in this screen.", "crm")


def capture_finance(page: Page) -> None:
    login(page, "finance@qsa-demo.in", "internal")

    # Finance hub and invoice register. The register panel is the default-open
    # panel, so the invoice picker is already on screen.
    page.goto(f"{BASE_URL}/internal/finance", wait_until="domcontentloaded")
    require_visible(page, "Download Tally CSV")
    require_visible(page, "Invoice register")
    screenshot_page(
        page,
        "finance_hub",
        "Finance hub: dispatch-to-invoice queue, invoice register, ageing, credit exposure, expense totals, and the Tally CSV export.",
        "role-finance",
    )

    # Expand the first seeded invoice without submitting anything.
    page.wait_for_timeout(750)
    register = page.locator("#panel-register")
    invoice_rows = register.locator("ul li button[aria-expanded]")
    if invoice_rows.count() == 0:
        raise AssertionError("No seeded invoice row is available in the invoice register")
    invoice_rows.first.click()
    page.wait_for_timeout(250)
    for label in ("View PDF", "Download PDF"):
        if not register.get_by_role("link", name=label).first.is_visible():
            raise AssertionError(f"Expanded invoice row is missing the {label!r} link")
    if not register.get_by_placeholder("Amount").first.is_visible():
        raise AssertionError("Expanded invoice row is missing the PaymentForm amount input")
    screenshot_page(
        page,
        "finance_invoice_register",
        "Invoice register: an expanded invoice with document links and the partial-payment form; no payment is submitted.",
        "role-finance",
    )

    document_link = register.locator('a[href^="/internal/finance/invoices/"]').filter(has_text="View document").first
    href = document_link.get_attribute("href")
    if not href:
        raise AssertionError("No invoice document link found in the expanded row")
    page.goto(f"{BASE_URL}{href}", wait_until="domcontentloaded")
    require_visible(page, "View PDF")
    require_visible(page, "Download PDF")
    screenshot_page(
        page,
        "finance_invoice_detail",
        "Invoice document detail: GST line items, totals, and View PDF / Download PDF actions.",
        "documents",
    )

    page.goto(f"{BASE_URL}/internal/credit-notes", wait_until="domcontentloaded")
    require_visible(page, "Note register")
    require_visible(page, "Create note")
    screenshot_page(
        page,
        "finance_credit_notes",
        "Credit / debit notes: note register with document links and the create-note form for credit or debit adjustments.",
        "role-finance",
    )

    page.goto(f"{BASE_URL}/internal/payroll", wait_until="domcontentloaded")
    require_visible(page, "Payroll runs")
    require_visible(page, "Create payroll run")
    screenshot_page(
        page,
        "finance_payroll",
        "Payroll: the run register with a View / generate link per run and the create-run form.",
        "role-finance",
    )

    # Discover a seeded run id from the register. Never press the generate
    # button: it deletes the run's existing slips before recreating them.
    run_link = page.locator('a[href^="/internal/payslips?run_id="]').first
    run_href = run_link.get_attribute("href") if run_link.count() else None
    if run_href:
        page.goto(f"{BASE_URL}{run_href}", wait_until="domcontentloaded")
        require_visible(page, "Generate salary slips for this run")
        caption = (
            "Salary slips: a seeded payroll run with its slips and the run-scoped generate button. "
            "The button is shown but not pressed, so no slips are deleted or regenerated."
        )
    else:
        page.goto(f"{BASE_URL}/internal/payslips", wait_until="domcontentloaded")
        require_visible(page, "Payslips")
        caption = (
            "Current limitation: no payroll run is seeded, so the run-scoped generate button cannot be "
            "shown from live data; this is the unscoped salary-slip register."
        )
    screenshot_page(page, "finance_payslips", caption, "role-finance")

    page.goto(f"{BASE_URL}/internal/bank", wait_until="domcontentloaded")
    require_visible(page, "Account register")
    require_visible(page, "Add bank account")
    screenshot_page(
        page,
        "finance_bank",
        "Bank accounts: account register and the add-bank-account form.",
        "role-finance",
    )

    page.goto(f"{BASE_URL}/internal/bank-statements", wait_until="domcontentloaded")
    require_visible(page, "Statement entries")
    require_visible(page, "Add entry")
    screenshot_page(
        page,
        "finance_bank_statements",
        "Bank statements: reconciliation entries and the add-entry form.",
        "role-finance",
    )

    page.goto(f"{BASE_URL}/internal/periods", wait_until="domcontentloaded")
    require_visible(page, "Period register")
    require_visible(page, "Create period")
    screenshot_page(
        page,
        "finance_periods",
        "Financial periods: period register with the close flag and the create-period form.",
        "role-finance",
    )

    # Settings is admin-only even though it carries finance controls.
    login(page, "admin@qsa-demo.in", "internal")
    page.goto(f"{BASE_URL}/internal/settings", wait_until="domcontentloaded")
    require_visible(page, "Save finance settings")
    require_visible(page, "Save module selection")
    screenshot_page(
        page,
        "finance_settings",
        "Settings (administrator): ageing and credit thresholds, Tally export, portal links, and the module selector.",
        "role-finance",
    )

    # People operations.
    page.goto(f"{BASE_URL}/internal/employees", wait_until="domcontentloaded")
    require_visible(page, "Employee register")
    require_visible(page, "Onboard employee")
    screenshot_page(
        page,
        "people_employees",
        "Employees: employee register and the full onboarding form.",
        "role-people",
    )

    page.goto(f"{BASE_URL}/internal/attendance", wait_until="domcontentloaded")
    require_visible(page, "Attendance register")
    require_visible(page, "Mark attendance")
    screenshot_page(
        page,
        "people_attendance",
        "Attendance: daily attendance register and the mark-attendance form.",
        "role-people",
    )

    page.goto(f"{BASE_URL}/internal/leave", wait_until="domcontentloaded")
    require_visible(page, "Leave register")
    require_visible(page, "Apply for leave")
    screenshot_page(
        page,
        "people_leave",
        "Leave requests: leave register and the apply-for-leave form.",
        "role-people",
    )


def main(group: str) -> int:
    with sync_playwright() as p:
        page = browser_page(p)
        if group in ("core", "all"):
            capture_core(page)
        if group in ("internal", "all"):
            capture_internal(page)
        if group in ("sales", "all"):
            capture_sales(page)
        if group in ("finance", "all"):
            capture_finance(page)
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--group", choices=["core", "internal", "sales", "finance", "all"], required=True)
    args = parser.parse_args()
    sys.exit(main(args.group))
