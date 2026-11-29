from __future__ import annotations

import json
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "docs" / "erp-master-guide.html"
MANIFEST = ROOT / "temp" / "master-guide-manifest.json"
CAPTURE = ROOT / "temp" / "capture_master_guide.py"
BUILD = ROOT / "temp" / "build_master_guide_pdf.py"
VERIFY = ROOT / "temp" / "verify_master_guide.py"
PDF = ROOT / "docs" / "QSA_Industries_ERP_Master_Guide.pdf"
PAGEMAP = ROOT / "temp" / "master-guide-pagemap.json"
CAPTURE_START = datetime(2026, 11, 27, 0, 0, 0)
ROLE_NAMES = [
    "Administrator",
    "Finance",
    "Logistics",
    "Quality control / QC staff",
    "Sales manager",
    "Sales director",
    "Sales representative",
    "Dealer",
    "Production manager",
    "Inventory manager",
]
REQUIRED_PDF_STRINGS = [
    "QSA Industries ERP Master Guide",
    "admin@qsa-demo.in",
    "Qsa@Demo2026",
    "View PDF",
    "Download PDF",
    "credit-note",
    "/dealer/catalog",
    "/internal/delivery",
    *ROLE_NAMES,
]
PLACEHOLDER_STRINGS = ["§", "TBD", "TODO", "FIXME", "Lorem ipsum", "PLACEHOLDER"]
ALLOWED_PREEXISTING_PATHS = {
    "HANDOFF.md",
    "web/AGENTS.md",
    "web/next.config.ts",
    "web/src/components/employee-onboarding-form.tsx",
    "web/src/components/quick-create-form.tsx",
    "web/src/components/ticket-create-form.tsx",
    ".superpowers/",
}

STUB_TERMS = [
    "dealer catalog",
    "delivery board",
    "dealer onboarding",
    "credit exposure",
    "team coverage",
]
DOC_STATEMENTS = [
    "View PDF uses inline response.",
    "Download PDF uses ?download=1 and attachment response.",
    "purchase-order",
    "sales-order",
    "invoice",
    "credit-note",
    "debit-note-&lt;note_number&gt;.pdf",
]

SECTION_IDS = [
    "quick-start",
    "handoff-map",
    "admin",
    "procurement",
    "production",
    "sales",
    "dealer",
    "logistics",
    "finance",
    "people",
    "documents",
    "appendix-a",
    "appendix-b",
    "appendix-c",
    "toc",
]


def flatten_outline(items):
    for item in items:
        if isinstance(item, list):
            yield from flatten_outline(item)
        else:
            yield item


def pdf_image_count(reader: PdfReader) -> int:
    count = 0
    for page in reader.pages:
        resources = page.get("/Resources", {})
        xobjects = resources.get("/XObject", {})
        for value in xobjects.values():
            obj = value.get_object()
            if obj.get("/Subtype") == "/Image":
                count += 1
    return count


def git_status_paths() -> list[str]:
    result = subprocess.run(
        ["git", "status", "--porcelain"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    return [line[3:].strip() for line in result.stdout.splitlines() if len(line) > 3]


def main() -> int:
    failures: list[str] = []

    def check(condition: bool, message: str) -> None:
        if condition:
            print(f"PASS: {message}")
        else:
            failures.append(message)
            print(f"FAIL: {message}")

    for path in (CAPTURE, BUILD, VERIFY, MANIFEST, HTML):
        check(path.exists(), f"exists: {path.relative_to(ROOT)}")

    if CAPTURE.exists():
        text = CAPTURE.read_text(encoding="utf-8")
        check("def main(" in text, "capture script defines main")
        check('"--group"' in text, "capture script parses --group")
        check("def browser_page(" in text, "capture script defines browser_page")
        check("def login(" in text, "capture script defines login")
        check("def screenshot_page(" in text, "capture script defines screenshot_page")

    if BUILD.exists():
        text = BUILD.read_text(encoding="utf-8")
        check("def main(" in text, "build script defines main")
        check('"--pass"' in text, "build script parses --pass")

    if MANIFEST.exists():
        try:
            data = json.loads(MANIFEST.read_text(encoding="utf-8"))
            check(isinstance(data.get("screenshots"), list), "manifest has screenshots list")
            manifest_ids = {item.get("id") for item in data.get("screenshots", []) if isinstance(item, dict)}
            expected_core_ids = {
                "core-landing",
                "core-portal-chooser",
                "core-internal-login",
                "core-sales-login",
                "core-dealer-login",
                "core-internal-nav-admin",
                "core-internal-nav-finance",
                "core-internal-nav-logistics",
                "core-internal-nav-qc",
                "core-sales-nav-manager",
                "core-sales-nav-director",
                "core-dealer-nav",
            }
            missing_core = sorted(expected_core_ids - manifest_ids)
            check(not missing_core, f"manifest has core screenshot ids (missing: {missing_core})")
            expected_internal_ids = {
                "internal-admin-users",
                "internal-admin-roles",
                "internal-admin-modules",
                "internal-audit",
                "internal-tickets",
                "internal-purchasing-form",
                "internal-purchasing-receive",
                "internal-po-detail",
                "internal-inventory",
                "internal-reorder",
                "internal-forecast",
                "internal-production",
                "internal-quality",
                "internal-assets",
            }
            missing_internal = sorted(expected_internal_ids - manifest_ids)
            check(not missing_internal, f"manifest has internal screenshot ids (missing: {missing_internal})")
            expected_sales_ids = {
                "sales-dashboard",
                "sales-orders-queue",
                "sales-orders-actions",
                "sales-order-detail",
                "sales-reports",
                "sales-team",
                "dealer-dashboard",
                "dealer-catalog-empty",
                "dealer-orders",
                "logistics-dispatch",
                "logistics-delivery-empty",
                "crm-leads",
                "crm-opportunities",
                "crm-quotations",
            }
            missing_sales = sorted(expected_sales_ids - manifest_ids)
            check(not missing_sales, f"manifest has sales/dealer/logistics screenshot ids (missing: {missing_sales})")
            expected_finance_ids = {
                "finance-hub",
                "finance-invoice-register",
                "finance-invoice-detail",
                "finance-credit-notes",
                "finance-payroll",
                "finance-payslips",
                "finance-bank",
                "finance-bank-statements",
                "finance-settings",
                "people-employees",
                "people-attendance",
                "people-leave",
                "finance-periods",
            }
            missing_finance = sorted(expected_finance_ids - manifest_ids)
            check(not missing_finance, f"manifest has finance/people screenshot ids (missing: {missing_finance})")
            for shot_id in ("dealer-catalog-empty", "logistics-delivery-empty"):
                if shot_id in manifest_ids:
                    entry = next(item for item in data["screenshots"] if item.get("id") == shot_id)
                    check("Current limitation" in entry.get("caption", ""), f"caption marks stubbed screen: {shot_id}")
            expected_ids = expected_core_ids | expected_internal_ids | expected_sales_ids | expected_finance_ids
            for shot_id in sorted(expected_ids & manifest_ids):
                entry = next(item for item in data["screenshots"] if item.get("id") == shot_id)
                shot_path = ROOT / entry["file"]
                check(shot_path.exists() and shot_path.stat().st_size > 0, f"screenshot exists: {shot_id}")
        except json.JSONDecodeError as exc:
            check(False, f"manifest is valid JSON ({exc})")

    if HTML.exists():
        text = HTML.read_text(encoding="utf-8")
        check('<html lang="en">' in text, "HTML declares lang=en")
        check("<head>" in text and "<body>" in text, "HTML has head and body")
        check("@page { size: A4; margin: 18mm 16mm 20mm; }" in text, "HTML has A4 print CSS")
        check("QSA Industries ERP Master Guide" in text, "HTML has exact title")
        for section in SECTION_IDS:
            check(f'id="{section}"' in text, f"HTML section id: {section}")
        check('id="toc-entries"' in text, "HTML has toc-entries")
        for section in SECTION_IDS:
            check(f'href="#{section}"' in text, f"TOC link to #{section}")

    if HTML.exists():
        html = HTML.read_text(encoding="utf-8")
        if MANIFEST.exists():
            try:
                data = json.loads(MANIFEST.read_text(encoding="utf-8"))
                entries = [item for item in data.get("screenshots", []) if isinstance(item, dict)]
                image_names = re.findall(r'<img src="\.\./temp/master-guide-shots/([^"]+)"', html)
                check(len(image_names) == len(entries), f"HTML embeds every manifest screenshot ({len(image_names)}/{len(entries)})")
                for entry in entries:
                    name = Path(entry.get("file", "")).name
                    check(f'src="../temp/master-guide-shots/{name}"' in html, f"HTML references screenshot: {entry.get('id')}")
                    check(entry.get("caption", "") in html, f"HTML uses manifest caption: {entry.get('id')}")

                check(html.count("<ol>") >= 15, f"HTML has numbered workflows ({html.count('<ol>')} ordered lists)")
                check(html.count("<figure>") >= len(entries), "HTML renders a figure for each screenshot")

                atlas_rows = re.findall(r'<tr data-route="([^"]+)">', html)
                check(len(atlas_rows) == 57, f"Appendix A has 57 screen-atlas rows (found {len(atlas_rows)})")
                for pattern in ("/internal/purchasing/[id]", "/internal/finance/invoices/[id]", "/internal/modules/[slug]"):
                    check(f'data-route="{pattern}"' in html, f"Appendix A keeps literal dynamic route {pattern}")

                index_terms = re.findall(r'class="index-term"', html)
                check(len(index_terms) >= 60, f"Appendix B has at least 60 index terms (found {len(index_terms)})")
                check(html.count("§") >= 60, f"Appendix B uses placeholder page numbers (found {html.count('§')})")
                check(len(re.findall(r"<dt>", html)) >= 25, f"Appendix C has at least 25 glossary terms (found {len(re.findall(r'<dt>', html))})")

                for statement in DOC_STATEMENTS:
                    check(statement in html, f"document workflow states: {statement}")

                flat = re.sub(r"\s+", " ", html)
                for term in STUB_TERMS:
                    positions = [m.start() for m in re.finditer(re.escape(term), flat, re.I)]
                    marked = any(
                        any(abs(pos - m.start()) <= 300 for m in re.finditer("Current limitation", flat, re.I))
                        for pos in positions
                    )
                    check(marked, f"Current limitation is near stub term: {term}")

                outline_keys = set(re.findall(r'data-page-key="([^"]+)"', html))
                check(len(outline_keys) >= 30, f"HTML defines at least 30 outline keys (found {len(outline_keys)})")
                check(PAGEMAP.exists(), "pass-1 page map exists")
                if PAGEMAP.exists():
                    try:
                        page_map = json.loads(PAGEMAP.read_text(encoding="utf-8"))
                        missing = sorted(key for key in outline_keys if not isinstance(page_map.get(key), int))
                        check(not missing, f"page map has an integer page for every outline key (missing: {missing})")
                    except json.JSONDecodeError as exc:
                        check(False, f"page map is valid JSON ({exc})")
                check(PDF.exists() and PDF.stat().st_size > 0, "pass-1 PDF exists and is non-zero")
            except json.JSONDecodeError as exc:
                check(False, f"manifest is valid JSON for guide checks ({exc})")

    if PDF.exists() and PDF.stat().st_size > 0:
        try:
            reader = PdfReader(str(PDF))
            check(True, "final PDF opens with pypdf")
            check(len(reader.pages) >= 40, f"final PDF has at least 40 pages ({len(reader.pages)})")
            check(
                PDF.stat().st_size >= 2 * 1024 * 1024,
                f"final PDF is at least 2 MB ({PDF.stat().st_size} bytes)",
            )

            outlines = list(flatten_outline(reader.outline))
            check(len(outlines) >= 30, f"final PDF has at least 30 bookmarks ({len(outlines)})")
            bad_destinations = []
            for item in outlines:
                try:
                    index = reader.get_destination_page_number(item)
                    if not isinstance(index, int) or not 0 <= index < len(reader.pages):
                        bad_destinations.append(getattr(item, "title", "<untitled>"))
                except Exception as exc:
                    bad_destinations.append(f"{getattr(item, 'title', '<untitled>')}: {exc}")
            check(not bad_destinations, f"all bookmark destinations resolve (bad: {bad_destinations[:5]})")

            entries = []
            if MANIFEST.exists():
                try:
                    entries = json.loads(MANIFEST.read_text(encoding="utf-8")).get("screenshots", [])
                except json.JSONDecodeError:
                    entries = []
            image_count = pdf_image_count(reader)
            check(
                image_count >= len(entries),
                f"PDF embeds every manifest screenshot ({image_count}/{len(entries)} image XObjects)",
            )

            stale_shots = []
            for entry in entries:
                path = ROOT / entry.get("file", "")
                if not path.exists() or path.stat().st_size == 0:
                    stale_shots.append(f"{entry.get('id')}:missing")
                elif datetime.fromtimestamp(path.stat().st_mtime) < CAPTURE_START:
                    stale_shots.append(f"{entry.get('id')}:stale")
            check(not stale_shots, f"screenshots captured this run (stale: {stale_shots[:5]})")

            pdf_text = "\n".join((page.extract_text() or "") for page in reader.pages)
            flat_pdf = re.sub(r"\s+", " ", pdf_text)
            compact_pdf = re.sub(r"\s+", "", pdf_text)
            for needle in REQUIRED_PDF_STRINGS:
                check(needle in flat_pdf, f"final PDF text contains: {needle}")
            for placeholder in PLACEHOLDER_STRINGS:
                check(placeholder not in flat_pdf, f"final PDF has no placeholder: {placeholder}")

            for term in STUB_TERMS:
                positions = [m.start() for m in re.finditer(re.escape(term), flat_pdf, re.I)]
                marked = any(
                    any(abs(pos - m.start()) <= 300 for m in re.finditer("Current limitation", flat_pdf, re.I))
                    for pos in positions
                )
                check(marked, f"final PDF marks stub near: {term}")

            if PAGEMAP.exists() and HTML.exists():
                try:
                    page_map = json.loads(PAGEMAP.read_text(encoding="utf-8"))
                    html_text = HTML.read_text(encoding="utf-8")
                    pageno_keys = dict.fromkeys(
                        re.findall(r'class="pageno" data-page-key="([^"]+)"', html_text)
                    )
                    mismatches = []
                    for key in pageno_keys:
                        match = re.search(re.escape(f"PG-{key}") + r"(\d+)", compact_pdf)
                        if not match:
                            mismatches.append(f"{key}:missing")
                        elif int(match.group(1)) != page_map.get(key):
                            mismatches.append(f"{key}:{match.group(1)}!={page_map.get(key)}")
                    check(
                        not mismatches,
                        f"TOC/index page numbers match page map (mismatches: {mismatches[:5]})",
                    )
                except json.JSONDecodeError as exc:
                    check(False, f"page map is valid JSON for PDF checks ({exc})")
        except Exception as exc:
            check(False, f"final PDF opens and validates with pypdf ({exc})")
    else:
        check(False, "final PDF exists and is non-zero")

    try:
        changed_paths = git_status_paths()
        unexpected = [
            path
            for path in changed_paths
            if not path.startswith(("docs/", "temp/")) and path not in ALLOWED_PREEXISTING_PATHS
        ]
        check(not unexpected, f"git status has no new source changes outside docs/temp (unexpected: {unexpected})")
    except Exception as exc:
        check(False, f"git status is readable ({exc})")

    if BUILD.exists():
        build_text = BUILD.read_text(encoding="utf-8")
        for token in ('p.chromium.launch', 'networkidle', "i.complete", 'page.pdf(', 'prefer_css_page_size=True',
                      'pypdf', 'add_outline_item', 'master-guide-pagemap.json', 'data-page-key'):
            check(token in build_text, f"renderer implements: {token}")

    if failures:
        return 1

    print("\nAll checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
