import pathlib
import re

root = pathlib.Path("web/src/app")
rows = []
for path in sorted(root.rglob("page.tsx")):
    text = path.read_text(encoding="utf-8")
    rel = str(path.relative_to(root)).replace("\\", "/")
    buttons = []
    for raw in re.findall(r"<button\b[^>]*>(.*?)</button>", text, re.S):
        clean = re.sub(r"<[^>]+>", " ", raw)
        clean = re.sub(r"\s+", " ", clean).strip()
        if clean and clean not in buttons:
            buttons.append(clean)
    links = []
    for raw in re.findall(r"<Link\b[^>]*>(.*?)</Link>", text, re.S):
        clean = re.sub(r"<[^>]+>", " ", raw)
        clean = re.sub(r"\s+", " ", clean).strip()
        if clean and clean not in links:
            links.append(clean)
    rows.append((rel, buttons[:8], links[:8]))

for rel, buttons, links in rows:
    print(f"{rel}\n  buttons: {' | '.join(buttons) or '—'}\n  links: {' | '.join(links) or '—'}")
