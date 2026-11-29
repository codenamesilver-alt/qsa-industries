from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import Page, sync_playwright
from pypdf import PdfReader, PdfWriter

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "docs" / "erp-master-guide.html"
PDF = ROOT / "docs" / "QSA_Industries_ERP_Master_Guide.pdf"
PAGEMAP = ROOT / "temp" / "master-guide-pagemap.json"
MEASURE_PDF = ROOT / "temp" / "master-guide-measure.pdf"
SOURCE_URL = HTML.as_uri()


def page_keys(page: Page) -> list[str]:
    return page.eval_on_selector_all(
        "[data-page-key]",
        "els => els.map(el => el.getAttribute('data-page-key'))",
    )


def inject_markers(page: Page) -> None:
    """Add tiny white text markers so pypdf can locate every keyed element."""
    page.evaluate(
        """() => {
            document.querySelectorAll('[data-page-key]').forEach((el) => {
                if (el.hasAttribute('data-measure')) return;
                const key = el.getAttribute('data-page-key');
                const isPageNumber = el.classList.contains('pageno');
                const prefix = isPageNumber ? 'PG' : 'HD';
                const span = document.createElement('span');
                span.setAttribute('data-measure', key);
                span.style.fontSize = '1pt';
                span.style.color = '#ffffff';
                span.textContent = prefix + '-' + key;
                el.insertBefore(span, el.firstChild);
            });
        }"""
    )


def resolve_page_numbers(page: Page, page_map: dict[str, int]) -> None:
    """Replace § placeholders in-memory only; the HTML source stays canonical."""
    page.evaluate(
        """(map) => {
            document.querySelectorAll('.pageno[data-page-key]').forEach((el) => {
                const value = map[el.getAttribute('data-page-key')];
                if (Number.isInteger(value)) el.textContent = String(value);
            });
        }""",
        page_map,
    )


def measure_pagemap(page: Page) -> dict[str, int]:
    page.pdf(
        path=str(MEASURE_PDF),
        format="A4",
        print_background=True,
        prefer_css_page_size=True,
    )
    pages = []
    reader = PdfReader(str(MEASURE_PDF))
    for pdf_page in reader.pages:
        pages.append(re.sub(r"\s+", "", pdf_page.extract_text() or ""))

    keys = page_keys(page)
    result: dict[str, int] = {}
    fallback: dict[str, int] = {}
    for key in keys:
        if not key:
            continue
        heading = f"HD-{key}"
        pageno = f"PG-{key}"
        for index, text in enumerate(pages, start=1):
            if heading in text:
                result[key] = index
                break
            if pageno in text and key not in fallback:
                fallback[key] = index
    for key, value in fallback.items():
        result.setdefault(key, value)

    missing = [key for key in keys if key and key not in result]
    if missing:
        raise RuntimeError(f"could not locate PDF pages for keys: {missing}")
    return result


def render_final(page: Page) -> None:
    page.pdf(
        path=str(PDF),
        format="A4",
        print_background=True,
        prefer_css_page_size=True,
    )


def outline_items(page: Page) -> list[dict[str, str]]:
    return page.evaluate(
        """() => Array.from(document.querySelectorAll('[data-outline]')).map(el => {
            const key = el.getAttribute('data-page-key');
            const raw = el.textContent.trim();
            const prefix = 'HD-' + key;
            const title = raw.startsWith(prefix) ? raw.slice(prefix.length).trim() : raw;
            return { key: key, title: title || key, tag: el.tagName };
        })"""
    )


def add_bookmarks(page: Page, page_map: dict[str, int]) -> int:
    """Attach top-level chapter and nested subsection bookmarks to the PDF."""
    items = outline_items(page)
    reader = PdfReader(str(PDF))
    writer = PdfWriter()
    writer.append(reader)
    parent = None
    added = 0
    for item in items:
        key = item["key"]
        target = page_map.get(key)
        if not isinstance(target, int):
            continue
        if item["tag"] == "H2":
            parent = writer.add_outline_item(title=item["title"], page_number=max(target - 1, 0))
        else:
            writer.add_outline_item(title=item["title"], page_number=max(target - 1, 0), parent=parent)
        added += 1
    with PDF.open("wb") as handle:
        writer.write(handle)
    return added


def open_source(page: Page, page_map: dict[str, int] | None = None) -> None:
    page.goto(SOURCE_URL, wait_until="networkidle")
    page.wait_for_function("Array.from(document.images).every(i => i.complete)")
    if page_map:
        resolve_page_numbers(page, page_map)
    inject_markers(page)


def run_pass(pass_number: int) -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 1000})
        try:
            if pass_number == 1:
                open_source(page)
                page_map = measure_pagemap(page)
                render_final(page)
                bookmarks = add_bookmarks(page, page_map)
                PAGEMAP.write_text(json.dumps(page_map, indent=2, sort_keys=True) + "\n", encoding="utf-8")
                print(f"pass 1: wrote {PDF.name} ({PDF.stat().st_size} bytes), {bookmarks} bookmarks, {len(page_map)} page keys")
                print(f"pass 1: wrote {PAGEMAP.name}")

                resolved = page.evaluate(
                    """() => Array.from(document.querySelectorAll('.pageno[data-page-key]'))
                        .map(el => el.textContent.trim())"""
                )
                if any(value == "§" for value in resolved):
                    print("pass 1: § placeholders remain in TOC and index for pass 2")
            else:
                if not PAGEMAP.exists():
                    raise RuntimeError(f"missing {PAGEMAP}; run --pass 1 first")
                page_map = json.loads(PAGEMAP.read_text(encoding="utf-8"))
                if not all(isinstance(value, int) for value in page_map.values()):
                    raise RuntimeError("page map contains non-integer values")
                open_source(page, page_map)
                measured = measure_pagemap(page)
                drifted = {key: (value, measured.get(key)) for key, value in page_map.items() if measured.get(key) != value}
                if drifted:
                    page_map = measured
                    resolve_page_numbers(page, page_map)
                    inject_markers(page)
                    render_final(page)
                    bookmarks = add_bookmarks(page, page_map)
                    PAGEMAP.write_text(json.dumps(page_map, indent=2, sort_keys=True) + "\n", encoding="utf-8")
                    print(f"pass 2: page numbers drifted for {len(drifted)} keys; re-rendered {bookmarks} bookmarks")
                else:
                    render_final(page)
                    bookmarks = add_bookmarks(page, page_map)
                    print(f"pass 2: page numbers stable; rendered final PDF with {bookmarks} bookmarks")
                print(f"pass 2: wrote {PDF.name} ({PDF.stat().st_size} bytes), {len(page_map)} page keys")
            return 0
        finally:
            browser.close()


def main(pass_number: int) -> int:
    if not HTML.exists():
        raise RuntimeError(f"missing source HTML: {HTML}")
    return run_pass(pass_number)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pass", dest="pass_number", choices=[1, 2], type=int, required=True)
    args = parser.parse_args()
    sys.exit(main(args.pass_number))
