from pathlib import Path

from pypdf import PdfReader

path = Path("docs/QSA_Industries_ERP_Master_Guide.pdf")
reader = PdfReader(str(path))
print("pages", len(reader.pages))

images = 0
for page in reader.pages:
    resources = page.get("/Resources", {})
    xobjects = resources.get("/XObject", {})
    for value in xobjects.values():
        obj = value.get_object()
        if obj.get("/Subtype") == "/Image":
            images += 1
print("images", images)


def flatten(items):
    for item in items:
        if isinstance(item, list):
            yield from flatten(item)
        else:
            yield item


outlines = list(flatten(reader.outline))
print("outlines", len(outlines))
print("first outline", outlines[0].title if outlines else None)

for index in range(min(6, len(reader.pages))):
    text = reader.pages[index].extract_text() or ""
    print(f"--- page {index + 1} ---")
    print(text[:1200].replace("\n", " | "))
