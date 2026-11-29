from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT / "docs" / "QSA_Industries_ERP_Master_Guide.pdf"
OUT = ROOT / "temp" / "master-guide-final-text.txt"

reader = PdfReader(str(PDF))
parts = []
for index, page in enumerate(reader.pages, start=1):
    parts.append(f"===== PAGE {index} =====\n{page.extract_text() or ''}")
OUT.write_text("\n".join(parts), encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)} ({len(reader.pages)} pages)")
