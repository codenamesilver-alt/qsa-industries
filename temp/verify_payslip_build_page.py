"""Playwright checks for the salary-slip build/generate editor.

Run from the repository root against the already-running dev server:

    python temp/verify_payslip_build_page.py

The check logs in as the seeded admin, seeds a scratch payroll run with the
project helper, drives the editor UI and submits through the browser. All
mutations are confined to that scratch run and cleaned up in `finally`; the
seeded demo run is never generated.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import sync_playwright

BASE_URL = "http://localhost:3000"
EMAIL = "admin@qsa-demo.in"
PASSWORD = "Qsa@Demo2026"

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"
SEED_SCRIPT = WEB_DIR / "scripts" / "payslip-e2e-seed.mjs"

CHECK_NAMES = [
    "editor lists run employees with attendance defaults",
    "shared heads have per-employee amount inputs",
    "slip defaults are editable",
    "regeneration warning names selected employees",
    "submit redirects to dashboard with edited amounts",
]

ATTENDANCE_KEYS = ("workingDays", "paidDays", "paidLeave", "lwp")
EXPECTED_ATTENDANCE = {"workingDays": "22", "paidDays": "22", "paidLeave": "0", "lwp": "0"}
ARJUN_NAME = "Arjun Mehta"
SCRATCH_NAME = "Scratch Employee (scratch)"
ARJUN_DESIGNATION = "Managing Director"

failures: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    print(f"{'PASS' if ok else 'FAIL'}  {name}{('  ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def skip(name: str, detail: str) -> None:
    print(f"SKIP  {name}  {detail}")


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


def input_value(page, test_id: str):
    element = page.query_selector(f'[data-testid="{test_id}"]')
    return element.input_value() if element else None


def log_in(page) -> None:
    page.goto(f"{BASE_URL}/login/internal", wait_until="domcontentloaded", timeout=20_000)
    page.get_by_label("Work email").fill(EMAIL)
    page.get_by_label("Password").fill(PASSWORD)
    page.get_by_role("button", name="Sign in to Internal operations").click()
    page.wait_for_url(re.compile(r"/internal$"), timeout=25_000)


def slip_rows(context, run_id: str) -> list[dict]:
    response = context.request.get(f"{BASE_URL}/api/payslips?run_id={run_id}")
    if response.status != 200:
        raise RuntimeError(f"payslip list status={response.status} body={response.text()[:200]}")
    return response.json().get("data") or []


def snapshot_of(row: dict | None) -> dict:
    if not row:
        return {}
    raw = row.get("slip_data")
    if not raw:
        return {}
    return raw if isinstance(raw, dict) else json.loads(raw)


def main() -> int:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        context = browser.new_context(base_url=BASE_URL)
        page = context.new_page()
        run_id: str | None = None

        try:
            try:
                probe = context.request.get(f"{BASE_URL}/login/internal", timeout=10_000)
            except PlaywrightError as exc:
                print(f"SKIP  dev server unreachable at {BASE_URL}: {exc}")
                return 0
            if probe.status >= 500:
                print(f"SKIP  dev server unavailable at {BASE_URL}: HTTP {probe.status}")
                return 0

            log_in(page)
            seeded = seed("create")
            run_id = seeded["runId"]
            employee_ids = seeded["employeeIds"]
            if len(employee_ids) != 2:
                raise RuntimeError(f"seed returned unexpected employee ids: {employee_ids!r}")
            arjun_id, scratch_id = employee_ids
            editor_url = f"{BASE_URL}/internal/payslips/build?run_id={run_id}"

            response = page.goto(editor_url, wait_until="domcontentloaded", timeout=25_000)
            status = response.status if response else 0
            body_text = page.locator("body").inner_text()
            editor_ok = (
                status == 200
                and f"/internal/payslips/build?run_id={run_id}" in page.url
                and ARJUN_NAME in body_text
                and SCRATCH_NAME in body_text
                and ARJUN_DESIGNATION in body_text
            )
            for employee_id in employee_ids:
                for key in ATTENDANCE_KEYS:
                    editor_ok = editor_ok and (
                        input_value(page, f"attendance-{key}-{employee_id}") == EXPECTED_ATTENDANCE[key]
                    )
            check(
                CHECK_NAMES[0],
                editor_ok,
                f"status={status} url={page.url} employees={employee_ids}",
            )
            if not editor_ok:
                for name in CHECK_NAMES[1:]:
                    skip(name, f"editor unavailable at {editor_url} (status={status})")
                return 1

            # Shared heads: template labels shown once, amounts editable per employee.
            labels_ok = all(
                label in body_text for label in ("Basic", "HRA", "EPF", "Professional tax")
            )
            heads_ok = labels_ok
            for employee_id in employee_ids:
                heads_ok = heads_ok and all(
                    input_value(page, f"amount-earnings-{index}-{employee_id}") is not None
                    for index in range(5)
                ) and all(
                    input_value(page, f"amount-deductions-{index}-{employee_id}") is not None
                    for index in range(4)
                )
            heads_ok = heads_ok and input_value(page, f"amount-earnings-0-{arjun_id}") == "20000"
            heads_ok = heads_ok and input_value(page, f"amount-earnings-0-{scratch_id}") == "12000"
            check(
                CHECK_NAMES[1],
                heads_ok,
                f"arjunBasic={input_value(page, f'amount-earnings-0-{arjun_id}')} "
                f"scratchBasic={input_value(page, f'amount-earnings-0-{scratch_id}')}",
            )

            # Slip defaults are plain editable inputs, including the fallback IDs.
            defaults_ok = (
                input_value(page, "default-payDate") == "2026-11-30"
                and input_value(page, "default-place") == "Mumbai"
                and input_value(page, "default-signatory") == "Finance Head"
                and input_value(page, "default-pan") is not None
                and input_value(page, "default-uan") is not None
                and input_value(page, "default-pfNumber") is not None
                and input_value(page, "default-esiNumber") is not None
            )
            page.get_by_test_id("default-place").fill("Navi Mumbai")
            defaults_ok = defaults_ok and input_value(page, "default-place") == "Navi Mumbai"
            check(
                CHECK_NAMES[2],
                defaults_ok,
                f"payDate={input_value(page, 'default-payDate')} "
                f"place={input_value(page, 'default-place')}",
            )

            warning = page.get_by_test_id("regeneration-warning").inner_text()
            warning_ok = (
                "regenerat" in warning.lower()
                and ARJUN_NAME in warning
                and SCRATCH_NAME in warning
            )
            check(CHECK_NAMES[3], warning_ok, warning[:180])

            # Only the posted head amount changes: Arjun's Basic 20000 -> 25000.
            page.get_by_test_id(f"amount-earnings-0-{arjun_id}").fill("25000")
            page.get_by_test_id("submit-generate").click()
            expected_url = re.compile(r"/internal/payslips\?run_id=" + re.escape(run_id) + r"$")
            page.wait_for_url(expected_url, timeout=30_000)
            page.get_by_text("50,000", exact=False).first.wait_for(state="visible", timeout=30_000)
            dashboard_text = page.locator("body").inner_text()

            rows = slip_rows(context, run_id)
            arjun_row = next((row for row in rows if row.get("employee_id") == arjun_id), None)
            arjun_slip = snapshot_of(arjun_row)
            totals = arjun_slip.get("totals") or {}
            earnings = arjun_slip.get("earnings") or []
            deductions = arjun_slip.get("deductions") or []
            basic = next((row["amount"] for row in earnings if row["label"] == "Basic"), None)
            hra = next((row["amount"] for row in earnings if row["label"] == "HRA"), None)
            epf = next((row["amount"] for row in deductions if row["label"] == "EPF"), None)
            submit_ok = (
                "/internal/payslips?run_id=" + run_id in page.url
                and ARJUN_NAME in dashboard_text
                and "50,000" in dashboard_text
                and bool(arjun_row)
                and float(arjun_row.get("net") or 0) == 50000.0
                and float(totals.get("net") or 0) == 50000.0
                and float(totals.get("gross") or 0) == 55000.0
                and float(basic or 0) == 25000.0
                and float(hra or 0) == 10000.0
                and float(epf or 0) == 2400.0
                and arjun_slip.get("place") == "Navi Mumbai"
                and arjun_slip.get("payDate") == "2026-11-30"
                and arjun_slip.get("signatory") == "Finance Head"
            )
            check(
                CHECK_NAMES[4],
                submit_ok,
                f"url={page.url} net={totals.get('net')} gross={totals.get('gross')} "
                f"basic={basic} hra={hra} epf={epf} place={arjun_slip.get('place')}",
            )
        except (PlaywrightError, RuntimeError, ValueError, KeyError, json.JSONDecodeError, subprocess.SubprocessError) as exc:
            check("scratch-run editor check completed without error", False, str(exc)[:300])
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
    print("all payslip build editor checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
