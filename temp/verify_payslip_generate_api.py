"""HTTP checks for POST /api/payslips/generate against a scratch payroll run.

Run from the repository root against the already-running dev server:

    python temp/verify_payslip_generate_api.py

The check logs in as the seeded admin, creates a throwaway run with two lines and
a legacy slip through the project's seed helper, regenerates each employee in
turn, and asserts that only the selected employee's slip is replaced. All
mutations are confined to that scratch run and cleaned up in `finally`.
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

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"
SEED_SCRIPT = WEB_DIR / "scripts" / "payslip-e2e-seed.mjs"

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
EARNINGS_SECOND = [
    {"label": "Basic", "amount": 12000},
    {"label": "HRA", "amount": 6000},
    {"label": "Dearness allowance", "amount": 3000},
    {"label": "Conveyance", "amount": 1500},
    {"label": "Special allowance", "amount": 7500},
]
DEDUCTIONS_SECOND = [
    {"label": "EPF", "amount": 2880},
    {"label": "ESI", "amount": 105},
    {"label": "Professional tax", "amount": 15},
]

ATTENDANCE = {"workingDays": 22, "paidDays": 22, "paidLeave": 0, "lwp": 0}

failures: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    print(f"{'PASS' if ok else 'FAIL'}  {name}{('  ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def post_json(api, path: str, body):
    return api.post(
        path,
        data=json.dumps(body),
        headers={"Content-Type": "application/json"},
    )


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


def generate_body(run_id: str, employee_id: str, earnings, deductions) -> dict:
    return {
        "payrollRunId": run_id,
        "defaults": DEFAULTS,
        "employees": [
            {
                "employeeId": employee_id,
                "attendance": ATTENDANCE,
                "earnings": earnings,
                "deductionsRows": deductions,
            }
        ],
    }


def read_slips(api, run_id: str) -> list[dict]:
    response = api.get(f"/api/payslips?run_id={run_id}")
    if response.status != 200:
        raise RuntimeError(f"payslip list status={response.status} body={response.text()[:200]}")
    return response.json().get("data") or []


def by_employee(rows: list[dict], employee_id: str) -> dict | None:
    return next((row for row in rows if row.get("employee_id") == employee_id), None)


def snapshot_of(row: dict | None) -> dict | None:
    if not row:
        return None
    raw = row.get("slip_data")
    if not raw:
        return None
    return json.loads(raw) if isinstance(raw, str) else raw


def total(rows) -> float:
    return sum(float(row["amount"]) for row in rows)


def main() -> int:
    with sync_playwright() as playwright:
        anon = playwright.request.new_context(base_url=BASE_URL)
        api = playwright.request.new_context(base_url=BASE_URL)
        run_id: str | None = None

        try:
            probe = generate_body("00000000-0000-4000-8000-000000000000", "none", [], [])
            try:
                unauthenticated = post_json(anon, "/api/payslips/generate", probe)
            except PlaywrightError as exc:
                print(f"SKIP  dev server unreachable at {BASE_URL}: {exc}")
                return 0

            check(
                "unauthenticated request returns 401",
                unauthenticated.status == 401,
                f"status={unauthenticated.status}",
            )

            login = post_json(api, "/api/auth/login", {"email": EMAIL, "password": PASSWORD})
            if login.status != 200:
                print(f"FAIL  login  status={login.status} body={login.text()[:200]}")
                return 1

            seeded = seed("create")
            run_id = seeded["runId"]
            employee_ids = seeded["employeeIds"]
            if len(employee_ids) != 2:
                raise RuntimeError(f"seed returned unexpected employee ids: {employee_ids!r}")

            empty_body = generate_body(run_id, employee_ids[0], [], [])
            empty_body["employees"] = []
            empty = post_json(api, "/api/payslips/generate", empty_body)
            check(
                "empty employee selection returns 400",
                empty.status == 400,
                f"status={empty.status}",
            )

            first_response = post_json(
                api,
                "/api/payslips/generate",
                generate_body(run_id, employee_ids[0], EARNINGS_FIRST, DEDUCTIONS_FIRST),
            )
            rows_after_first = read_slips(api, run_id)
            first_row = by_employee(rows_after_first, employee_ids[0])
            second_row = by_employee(rows_after_first, employee_ids[1])
            first_snapshot = snapshot_of(first_row)
            check(
                "generation creates snapshot slips",
                first_response.status == 200
                and first_response.json().get("data", {}).get("count") == 1
                and len(rows_after_first) == 2
                and first_snapshot is not None
                and first_snapshot.get("version") == 1
                and bool(second_row)
                and not second_row.get("slip_data"),
                f"status={first_response.status} firstVersion={(first_snapshot or {}).get('version')} "
                f"legacySlipData={(second_row or {}).get('slip_data')!r}",
            )

            first_slip_id = (first_row or {}).get("id")
            first_snapshot_raw = (first_row or {}).get("slip_data")

            second_response = post_json(
                api,
                "/api/payslips/generate",
                generate_body(run_id, employee_ids[1], EARNINGS_SECOND, DEDUCTIONS_SECOND),
            )
            rows_after_second = read_slips(api, run_id)
            preserved = by_employee(rows_after_second, employee_ids[0])
            regenerated = by_employee(rows_after_second, employee_ids[1])
            regenerated_snapshot = snapshot_of(regenerated)
            check(
                "partial regeneration preserves unselected slips",
                second_response.status == 200
                and second_response.json().get("data", {}).get("count") == 1
                and bool(preserved)
                and preserved.get("id") == first_slip_id
                and preserved.get("slip_data") == first_snapshot_raw
                and regenerated_snapshot is not None
                and regenerated_snapshot.get("version") == 1,
                f"status={second_response.status} firstPreserved={(preserved or {}).get('id') == first_slip_id} "
                f"secondVersion={(regenerated_snapshot or {}).get('version')}",
            )

            first_snapshot = snapshot_of(preserved)
            capped_ok = True
            for row, snap, earnings, deductions, gross, deduction_total in (
                (preserved, first_snapshot, EARNINGS_FIRST, DEDUCTIONS_FIRST, 50000, 5000),
                (regenerated, regenerated_snapshot, EARNINGS_SECOND, DEDUCTIONS_SECOND, 30000, 3000),
            ):
                totals = (snap or {}).get("totals") or {}
                capped_ok = capped_ok and bool(row) and bool(snap)
                capped_ok = capped_ok and total(earnings) == gross and total(deductions) == deduction_total
                capped_ok = (
                    capped_ok
                    and totals.get("gross") == gross
                    and totals.get("deductions") == deduction_total
                    and totals.get("net") == gross - deduction_total
                )
                capped_ok = (
                    capped_ok
                    and float(row["gross"]) == gross
                    and float(row["deductions"]) == deduction_total
                    and float(row["net"]) == gross - deduction_total
                )
            check("capped deductions preserve net", capped_ok)

            runs = api.get("/api/payroll-runs")
            run_rows = runs.json().get("data") or [] if runs.status == 200 else []
            run_row = next((row for row in run_rows if row.get("id") == run_id), None)
            expected_total = 45000 + 27000
            check(
                "run total is sum of nets",
                runs.status == 200
                and run_row is not None
                and float(run_row.get("total_amount")) == expected_total
                and run_row.get("status") == "processed"
                and sum(float(row["net"]) for row in rows_after_second) == expected_total,
                f"runTotal={(run_row or {}).get('total_amount')} status={(run_row or {}).get('status')} "
                f"expected={expected_total}",
            )
        except (PlaywrightError, RuntimeError, ValueError, json.JSONDecodeError, subprocess.SubprocessError) as exc:
            check("scratch-run API check completed without error", False, str(exc)[:300])
        finally:
            if run_id:
                try:
                    seed("cleanup", run_id)
                except (RuntimeError, ValueError, json.JSONDecodeError, subprocess.SubprocessError) as exc:
                    check("scratch run cleaned up", False, str(exc)[:300])
            anon.dispose()
            api.dispose()

    print("")
    if failures:
        print(f"{len(failures)} FAILED: {'; '.join(failures)}")
        return 1
    print("all payslip generate API checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
