"""HTTP checks for GET /api/payslips/[id]/pdf against a scratch payroll run.

Run from the repository root against the already-running dev server:

    python temp/verify_payslip_pdf.py

The check logs in as the seeded admin, creates a throwaway run with the project's
seed helper and generates one slip through the real generate API using the same
payload shape as the generate-API check. It then reads that slip and the run's
untouched legacy slip, and asserts authentication, 404 handling, inline viewing
and safe attachment downloads. All mutations are confined to the scratch run and
cleaned up in `finally`. The seeded demo run is never generated or fetched.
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
EARNINGS = [
    {"label": "Basic", "amount": 20000},
    {"label": "HRA", "amount": 10000},
    {"label": "Dearness allowance", "amount": 5000},
    {"label": "Conveyance", "amount": 2500},
    {"label": "Special allowance", "amount": 12500},
]
DEDUCTIONS = [
    {"label": "EPF", "amount": 4800},
    {"label": "ESI", "amount": 175},
    {"label": "Professional tax", "amount": 25},
]
ATTENDANCE = {"workingDays": 22, "paidDays": 22, "paidLeave": 0, "lwp": 0}

SAFE_FILENAME = re.compile(r"[A-Za-z0-9._-]+")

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


def generate_body(run_id: str, employee_id: str) -> dict:
    return {
        "payrollRunId": run_id,
        "defaults": DEFAULTS,
        "employees": [
            {
                "employeeId": employee_id,
                "attendance": ATTENDANCE,
                "earnings": EARNINGS,
                "deductionsRows": DEDUCTIONS,
            }
        ],
    }


def read_slips(api, run_id: str) -> list[dict]:
    response = api.get(f"/api/payslips?run_id={run_id}")
    if response.status != 200:
        raise RuntimeError(f"payslip list status={response.status} body={response.text()[:200]}")
    return response.json().get("data") or []


def filename_of(response) -> str:
    match = re.search(r'filename="([^"]*)"', response.headers.get("content-disposition", ""))
    return match.group(1) if match else ""


def main() -> int:
    with sync_playwright() as playwright:
        anon = playwright.request.new_context(base_url=BASE_URL)
        api = playwright.request.new_context(base_url=BASE_URL)
        run_id: str | None = None

        try:
            try:
                anon.get("/api/payslips")
            except PlaywrightError as exc:
                print(f"SKIP  dev server unreachable at {BASE_URL}: {exc}")
                return 0

            login = post_json(api, "/api/auth/login", {"email": EMAIL, "password": PASSWORD})
            if login.status != 200:
                raise RuntimeError(f"login status={login.status} body={login.text()[:200]}")

            seeded = seed("create")
            run_id = seeded["runId"]
            employee_ids = seeded["employeeIds"]
            if len(employee_ids) != 2:
                raise RuntimeError(f"seed returned unexpected employee ids: {employee_ids!r}")

            generated = post_json(api, "/api/payslips/generate", generate_body(run_id, employee_ids[0]))
            if generated.status != 200:
                raise RuntimeError(f"generate status={generated.status} body={generated.text()[:200]}")

            rows = read_slips(api, run_id)
            full = next(
                (row for row in rows if row.get("employee_id") == employee_ids[0] and row.get("slip_data")),
                None,
            )
            legacy = next(
                (row for row in rows if row.get("employee_id") == employee_ids[1] and not row.get("slip_data")),
                None,
            )
            if not full or not legacy:
                raise RuntimeError(f"expected one full and one legacy slip, got {[(r.get('id'), bool(r.get('slip_data'))) for r in rows]!r}")
            pdf_url = f"/api/payslips/{full['id']}/pdf"

            unauthenticated = anon.get(pdf_url)
            check(
                "unauthenticated pdf request returns 401",
                unauthenticated.status == 401,
                f"status={unauthenticated.status}",
            )

            legacy_response = api.get(f"/api/payslips/{legacy['id']}/pdf")
            check(
                "legacy slip returns 404",
                legacy_response.status == 404,
                f"status={legacy_response.status}",
            )

            view = api.get(pdf_url)
            disposition = view.headers.get("content-disposition", "")
            check(
                "view response is an inline pdf",
                view.status == 200
                and "application/pdf" in view.headers.get("content-type", "")
                and "inline" in disposition
                and view.body().startswith(b"%PDF-"),
                f"status={view.status} type={view.headers.get('content-type', '')!r} "
                f"disposition={disposition!r} prefix={view.body()[:5]!r}",
            )

            download = api.get(pdf_url + "?download=1")
            filename = filename_of(download)
            check(
                "download response is an attachment with a safe filename",
                download.status == 200
                and "application/pdf" in download.headers.get("content-type", "")
                and "attachment" in download.headers.get("content-disposition", "")
                and bool(SAFE_FILENAME.fullmatch(filename))
                and " " not in filename
                and '"' not in filename,
                f"status={download.status} disposition={download.headers.get('content-disposition', '')!r}",
            )
        except (PlaywrightError, RuntimeError, ValueError, json.JSONDecodeError, subprocess.SubprocessError) as exc:
            print(f"ERROR  scratch-run PDF check aborted: {str(exc)[:300]}")
            return 1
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
    print("all payslip PDF checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
