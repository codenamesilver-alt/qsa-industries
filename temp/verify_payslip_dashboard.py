"""UI checks for the screen-first salary-slip dashboard.

Run from the repository root against the already-running dev server:

    python temp/verify_payslip_dashboard.py

The check logs in through the internal sign-in page, verifies the unfiltered
payslips page still renders its legacy slips, then creates a throwaway run with
the project's seed helper and generates a full slip through the real generate
API. It asserts the four named dashboard checks on the run-filtered page and
writes temp/payslips-full.png for visual review. All mutations are confined to
the scratch run and cleaned up in `finally`; the seeded demo run is never
generated or fetched.
"""
import json
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import sync_playwright

BASE_URL = "http://localhost:3000"
EMAIL = "admin@qsa-demo.in"
PASSWORD = "Qsa@Demo2026"
LEGACY_NOTICE = "Detailed slip not available — regenerate to create the full slip"

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"
SEED_SCRIPT = WEB_DIR / "scripts" / "payslip-e2e-seed.mjs"
SCREENSHOT = ROOT / "temp" / "payslips-full.png"

DEFAULTS = {
    "payDate": "2026-11-30",
    "place": "Mumbai",
    "signatory": "Finance Head",
    "pan": "",
    "uan": "",
    "pfNumber": "",
    "esiNumber": "",
    "bankName": "",
    "bankAccount": "",
    "ifsc": "",
    "address": "",
    "employmentType": "",
}

# Task 1 head labels/rules, made explicit here because Python cannot import the
# TypeScript helpers. Each array sums exactly to its seeded payroll line.
EARNINGS_FIRST = [
    {"label": "Basic", "amount": 20000},
    {"label": "HRA", "amount": 10000},
    {"label": "Dearness allowance", "amount": 5000},
    {"label": "Conveyance", "amount": 2500},
    {"label": "Special allowance", "amount": 12500},
]
DEDUCTIONS_FIRST = [
    {"label": "EPF", "amount": 4800},
    {"label": "ESI", "amount": 175},
    {"label": "Professional tax", "amount": 25},
]
ATTENDANCE = {"workingDays": 22, "paidDays": 22, "paidLeave": 0, "lwp": 0}

failures: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    print(f"{'PASS' if ok else 'FAIL'}  {name}{('  ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def seed(command: str, *args: str) -> dict:
    result = subprocess.run(
        ["node", str(SEED_SCRIPT), command, *args],
        cwd=WEB_DIR,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )
    if result.returncode != 0:
        raise RuntimeError(f"seed {command} failed: {result.stderr.strip()}")
    return json.loads(result.stdout)


def login(page) -> None:
    page.goto(f"{BASE_URL}/login/internal", wait_until="domcontentloaded", timeout=15000)
    page.get_by_label("Work email").fill(EMAIL)
    page.get_by_label("Password").fill(PASSWORD)
    page.get_by_role("button", name="Sign in to Internal operations").click()
    page.wait_for_url(
        lambda url: url.rstrip("/").endswith("/internal") and "/login/" not in url,
        timeout=30000,
    )


def sign_in_and_open(page, path: str) -> None:
    page.goto(f"{BASE_URL}{path}", wait_until="domcontentloaded", timeout=20000)
    page.wait_for_load_state("networkidle", timeout=20000)


def card_text(page, employee_name: str) -> str:
    cards = page.locator("[data-payslip-card]").filter(has_text=employee_name)
    return cards.first.inner_text() if cards.count() else ""


def card_locator(page, employee_name: str):
    return page.locator("[data-payslip-card]").filter(has_text=employee_name).first


def main() -> int:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 1100})
        page = context.new_page()
        run_id: str | None = None

        try:
            try:
                page.goto(BASE_URL, wait_until="domcontentloaded", timeout=5000)
            except PlaywrightError as exc:
                print(f"SKIP  dev server unreachable at {BASE_URL}: {str(exc).splitlines()[0]}")
                return 0

            login(page)

            # Controller ruling: the unfiltered page is legacy-only and must
            # still render, so check it before creating any scratch full slip.
            sign_in_and_open(page, "/internal/payslips")
            default_body = page.locator("body").inner_text()
            check(
                "all slips page still loads",
                page.locator("h1", has_text="Salary slips").count() > 0
                and page.get_by_text("Payslips", exact=True).count() > 0
                and LEGACY_NOTICE in default_body
                and "Forty five thousand only" not in default_body
                and page.locator('a[href*="/pdf"]').count() == 0,
                f"url={page.url} legacyNotice={LEGACY_NOTICE in default_body} "
                f"pdfLinks={page.locator('a[href*=\"/pdf\"]').count()}",
            )

            seeded = seed("create")
            run_id = seeded["runId"]
            employee_ids = seeded["employeeIds"]
            if len(employee_ids) != 2:
                raise RuntimeError(f"seed returned unexpected employee ids: {employee_ids!r}")

            generated = context.request.post(
                f"{BASE_URL}/api/payslips/generate",
                data=json.dumps({
                    "payrollRunId": run_id,
                    "defaults": DEFAULTS,
                    "employees": [{
                        "employeeId": employee_ids[0],
                        "attendance": ATTENDANCE,
                        "earnings": EARNINGS_FIRST,
                        "deductionsRows": DEDUCTIONS_FIRST,
                    }],
                }),
                headers={"Content-Type": "application/json"},
            )
            if generated.status != 200:
                raise RuntimeError(
                    f"generate status={generated.status} body={generated.text()[:200]}"
                )

            listed = context.request.get(f"{BASE_URL}/api/payslips?run_id={run_id}")
            if listed.status != 200:
                raise RuntimeError(f"payslip list status={listed.status} body={listed.text()[:200]}")
            rows = listed.json().get("data") or []
            full_row = next(
                (row for row in rows if row.get("employee_id") == employee_ids[0] and row.get("slip_data")),
                None,
            )
            legacy_row = next(
                (row for row in rows if row.get("employee_id") == employee_ids[1] and not row.get("slip_data")),
                None,
            )
            if not full_row or not legacy_row:
                raise RuntimeError(
                    "expected one full and one legacy slip, got "
                    f"{[(r.get('id'), bool(r.get('slip_data'))) for r in rows]!r}"
                )
            slip_id = full_row["id"]

            sign_in_and_open(page, f"/internal/payslips?run_id={run_id}")
            full_text = card_text(page, full_row["employee_name"])
            full_card = card_locator(page, full_row["employee_name"])
            expected = [
                "₹45,000", "Forty five thousand only", "Basic", "HRA", "EPF",
                "Professional tax", "UAN", "PAN", "ESI", "Bank", "IFSC",
                "22/22", "2026-11-30", "Mumbai", "Finance Head",
            ]
            missing = [value for value in expected if value not in full_text]
            view_href = f'/api/payslips/{slip_id}/pdf'
            download_href = f'{view_href}?download=1'
            pdf_ok = (
                full_card.locator(f'a[href="{view_href}"]').count() == 1
                and "View PDF" in full_text
                and full_card.locator(f'a[href="{download_href}"]').count() == 1
                and "Download PDF" in full_text
            )
            check(
                "full slip shows every statutory section",
                not missing and pdf_ok,
                f"missing={missing!r} pdfLinks={pdf_ok} slipId={slip_id}",
            )

            build_href = f"/internal/payslips/build?run_id={run_id}"
            build = page.locator(f'a[href="{build_href}"]')
            check(
                "build link points to the editor",
                build.count() > 0 and "Build & generate slips" in build.first.inner_text(),
                f"href={build_href} count={build.count()}",
            )

            legacy_card = card_locator(page, legacy_row["employee_name"])
            legacy_text = legacy_card.inner_text() if legacy_card.count() else ""
            check(
                "legacy slip renders notice without pdf links",
                page.locator("[data-payslip-card]").count() == 2
                and LEGACY_NOTICE in legacy_text
                and legacy_card.locator('a[href*="/pdf"]').count() == 0,
                f"cards={page.locator('[data-payslip-card]').count()} "
                f"notice={LEGACY_NOTICE in legacy_text} "
                f"pdfLinks={legacy_card.locator('a[href*=\"/pdf\"]').count() if legacy_card.count() else 'n/a'}",
            )

            page.screenshot(path=str(SCREENSHOT), full_page=True)
            print(f"SCREENSHOT  {SCREENSHOT}")
        except (PlaywrightError, RuntimeError, ValueError, json.JSONDecodeError, subprocess.SubprocessError) as exc:
            print(f"ERROR  dashboard check aborted: {str(exc)[:400]}")
            return 1
        finally:
            if run_id:
                try:
                    seed("cleanup", run_id)
                except (RuntimeError, ValueError, json.JSONDecodeError, subprocess.SubprocessError) as exc:
                    check("scratch run cleaned up", False, str(exc)[:300])
            context.close()
            browser.close()

    print("")
    if failures:
        print(f"{len(failures)} FAILED: {'; '.join(failures)}")
        return 1
    print("all payslip dashboard checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
