"""HTTP checks for the authenticated business-document PDF route.

Run from the repository root against the already-running dev server:

    python temp/verify_document_pdf.py

The check logs in as the seeded admin so the session cookie is a real one, then
reads the document ids the app already exposes (registers, page payloads and the
credit-note API) rather than inventing them. A document type with no rows is
reported as SKIP, not as a failure.
"""
import re
import sys
import uuid

from playwright.sync_api import sync_playwright

BASE_URL = "http://localhost:3000"
EMAIL = "admin@qsa-demo.in"
PASSWORD = "Qsa@Demo2026"

UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"

failures: list[str] = []

DOCUMENT_PREFIXES = (
    "/api/documents/purchase-order/",
    "/api/documents/sales-order/",
    "/api/documents/invoice/",
    "/api/documents/credit-note/",
)
DOCUMENT_URL = re.compile(
    r"^/api/documents/(purchase-order|sales-order|invoice|credit-note)/" + UUID + r"(\?download=1)?$"
)


def check(name: str, ok: bool, detail: str = "") -> None:
    print(f"{'PASS' if ok else 'FAIL'}  {name}{('  ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def dedupe(values):
    seen = set()
    ordered = []
    for value in values:
        if value and value not in seen:
            seen.add(value)
            ordered.append(value)
    return ordered


def discover_document_ids(api) -> tuple[dict[str, list[str]], list[str]]:
    """Read real ids from the app's existing read surfaces.

    Returns the ids per URL document type plus the ids of rows whose note_type
    is a debit note: those still use the credit-note URL but must be named as
    debit notes in the PDF filename.
    """
    ids: dict[str, list[str]] = {}
    debit_note_ids: list[str] = []

    credit_notes = api.get("/api/credit-notes")
    if credit_notes.ok:
        try:
            rows = credit_notes.json().get("data") or []
        except Exception:
            rows = []
        ids["credit-note"] = dedupe(row.get("id") for row in rows)
        debit_note_ids = dedupe(
            row.get("id")
            for row in rows
            if str(row.get("note_type") or "").strip().lower() == "debit"
        )
    else:
        ids["credit-note"] = []

    purchasing = api.get("/internal/purchasing")
    if purchasing.ok:
        # The register is a client component, so its rows arrive in the RSC
        # payload rather than as anchors. Each purchase order row serialises its
        # id immediately before its po_number, inside a JS string where the
        # quotes may be backslash-escaped.
        ids["purchase-order"] = dedupe(
            re.findall(r'(' + UUID + r')\\?",\\?"po_number', purchasing.text())
        )
    else:
        ids["purchase-order"] = []

    sales_orders = api.get("/sales/orders")
    if sales_orders.ok:
        ids["sales-order"] = dedupe(re.findall(r"/sales/orders/(" + UUID + r")", sales_orders.text()))
    else:
        ids["sales-order"] = []

    finance = api.get("/internal/finance")
    if finance.ok:
        ids["invoice"] = dedupe(
            re.findall(r"/internal/finance/invoices/(" + UUID + r")", finance.text())
        )
    else:
        ids["invoice"] = []

    return ids, debit_note_ids


def header_filename(content_disposition: str) -> str | None:
    match = re.search(r'filename="([^"]*)"', content_disposition)
    return match.group(1) if match else None


def assert_document_links(page, label: str, path: str, expected_prefix: str, row_selector: str | None = None) -> None:
    """Check the visible View/Download links on one register or document page.

    A register with no rows is a SKIP, because there is no row to attach a link
    to. RecordPicker rows keep their links in the collapsed body, so callers
    pass a selector whose first element can be opened.
    """
    response = page.goto(BASE_URL + path, wait_until="domcontentloaded")
    check(f"{label} page loads", response is not None and response.ok, f"status={response.status if response else 'none'}")

    if row_selector:
        rows = page.locator(row_selector)
        if rows.count() == 0:
            print(f"SKIP  {label} has no rows")
            return
        opener = rows.first.locator("button[aria-expanded]").first
        if opener.count():
            opener.click()

    links = page.locator('a[href^="/api/documents/"]').evaluate_all(
        """(nodes) => nodes.map((node) => ({
            href: node.getAttribute("href") || "",
            text: (node.textContent || "").trim(),
            target: node.getAttribute("target"),
            rel: node.getAttribute("rel"),
        }))"""
    )
    views = [link for link in links if link["text"] == "View PDF"]
    downloads = [link for link in links if link["text"] == "Download PDF"]
    check(
        f"{label} exposes view and download links",
        bool(views) and bool(downloads),
        f"view={len(views)} download={len(downloads)} total={len(links)}",
    )
    bad_hrefs = [
        link["href"]
        for link in links
        if DOCUMENT_URL.fullmatch(link["href"]) is None or not link["href"].startswith(expected_prefix)
    ]
    check(f"{label} links use allowed document URLs", not bad_hrefs, f"bad={bad_hrefs[:3]!r}")
    check(
        f"{label} download links request an attachment",
        all(link["href"].endswith("?download=1") for link in downloads) and bool(downloads),
    )
    check(
        f"{label} view links open safely in a new tab",
        bool(views)
        and all(link["target"] == "_blank" and "noopener" in (link["rel"] or "") and "noreferrer" in (link["rel"] or "") for link in views),
        f"view={[(link['target'], link['rel']) for link in views[:3]]!r}",
    )


def check_register_links(page, ids: dict[str, list[str]]) -> None:
    """Step 1: every document register and document page shows both links."""
    registers = (
        ("purchasing register", "/internal/purchasing?open=register", "purchase-order", "#register tbody tr"),
        ("sales order queue", "/sales/orders", "sales-order", "ul > li:has(button[aria-expanded])"),
        ("dealer order history", "/dealer/orders", "sales-order", "ul > li:has(button[aria-expanded])"),
        ("dispatch queue", "/internal/orders", "sales-order", "div.space-y-4 > div, div.divide-y > div.py-4"),
        ("invoice register", "/internal/finance?open=register", "invoice", "#register li"),
        ("credit note register", "/internal/credit-notes", "credit-note", "table tbody tr"),
    )
    for label, path, document_type, row_selector in registers:
        assert_document_links(page, label, path, f"/api/documents/{document_type}/", row_selector)

    document_pages = (
        ("purchase order document", "/internal/purchasing/{id}", "purchase-order", ids.get("purchase-order")),
        ("sales order document", "/sales/orders/{id}", "sales-order", ids.get("sales-order")),
        ("invoice document", "/internal/finance/invoices/{id}", "invoice", ids.get("invoice")),
    )
    for label, template, document_type, document_ids in document_pages:
        if not document_ids:
            print(f"SKIP  {label} has no document id available")
            continue
        path = template.format(id=document_ids[0])
        assert_document_links(page, label, path, f"/api/documents/{document_type}/")


def main() -> int:
    with sync_playwright() as playwright:
        anon = playwright.request.new_context(base_url=BASE_URL)
        api = playwright.request.new_context(base_url=BASE_URL)

        login = api.post("/api/auth/login", data={"email": EMAIL, "password": PASSWORD})
        if login.status != 200:
            print(f"FAIL  login  status={login.status} body={login.text()[:200]}")
            return 1

        ids, debit_note_ids = discover_document_ids(api)
        for document_type in ("purchase-order", "sales-order", "invoice", "credit-note"):
            if not ids.get(document_type):
                print(f"SKIP  no {document_type} rows available")

        # The register links are client-rendered, so check them in a real page
        # using the same session cookie the API checks logged in with.
        browser = playwright.chromium.launch(headless=True)
        page_context = browser.new_context()
        page_context.add_cookies(
            [{"name": cookie["name"], "value": cookie["value"], "url": BASE_URL} for cookie in api.cookies()]
        )
        page = page_context.new_page()
        check_register_links(page, ids)
        page_context.close()
        browser.close()

        # Pick any real id for the checks that do not depend on the document type.
        sample_id = next((rows[0] for rows in ids.values() if rows), "00000000-0000-4000-8000-000000000000")

        # --- authentication and not-found behaviour ----------------------------
        unauth = anon.get(f"/api/documents/purchase-order/{sample_id}")
        check("unauthenticated request returns 401", unauth.status == 401, f"status={unauth.status}")

        unknown = api.get(f"/api/documents/purchase-order/{uuid.uuid4()}")
        check("unknown document id returns 404", unknown.status == 404, f"status={unknown.status}")

        # --- view and download -------------------------------------------------
        for document_type in ("purchase-order", "sales-order", "invoice", "credit-note"):
            rows = ids.get(document_type) or []
            if not rows:
                continue
            document_id = rows[0]

            view = api.get(f"/api/documents/{document_type}/{document_id}")
            content_type = view.headers.get("content-type", "")
            disposition = view.headers.get("content-disposition", "")
            body = view.body()
            check(
                "view response is an inline PDF",
                view.status == 200
                and "application/pdf" in content_type
                and "inline" in disposition
                and body.startswith(b"%PDF-"),
                f"{document_type} status={view.status} type={content_type} disposition={disposition}",
            )

            download = api.get(f"/api/documents/{document_type}/{document_id}?download=1")
            disposition = download.headers.get("content-disposition", "")
            check(
                "download response is an attachment",
                download.status == 200 and "attachment" in disposition and ".pdf" in disposition,
                f"{document_type} status={download.status} disposition={disposition}",
            )

            filename = header_filename(disposition)
            check(
                "download filename is sanitised",
                filename is not None
                and re.fullmatch(r"[A-Za-z0-9._-]+", filename) is not None
                and not any(character in filename for character in ('/', "\\", '"', " ")),
                f"{document_type} filename={filename!r}",
            )

        # A debit note shares the credit-note URL but must be named as a debit
        # note. The seed database does not always contain one, so SKIP instead of
        # failing when there is no such row to request.
        if debit_note_ids:
            debit_id = debit_note_ids[0]
            debit = api.get(f"/api/documents/credit-note/{debit_id}?download=1")
            debit_filename = header_filename(debit.headers.get("content-disposition", "")) or ""
            check(
                "debit note filename says debit-note",
                debit.status == 200
                and debit_filename.startswith("debit-note-")
                and debit_filename.endswith(".pdf"),
                f"status={debit.status} filename={debit_filename!r}",
            )
        else:
            print("SKIP  no debit-note rows available")

        api.dispose()
        anon.dispose()

    print("")
    if failures:
        print(f"{len(failures)} FAILED: {'; '.join(failures)}")
        return 1
    print("all document PDF checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
