import pathlib
import re

root = pathlib.Path("web/src/app")
rows = []
for p in root.rglob("page.tsx"):
    text = p.read_text(encoding="utf-8")
    rel = str(p.relative_to(root)).replace("\\", "/")
    roles_match = re.search(r"const roles\s*=\s*\[([^\]]*)\]", text)
    if roles_match:
        roles = ",".join(x.strip().strip('"').strip("'") for x in roles_match.group(1).split(",") if x.strip())
    else:
        roles = "signed-in (portal guard)"
    title_match = re.search(r'title="([^"]+)"', text) or re.search(r"title=\{[^}]*\}\}", text)
    title = title_match.group(1) if title_match and title_match.lastindex else ""
    rows.append((rel, roles, title))
rows.sort()
print(f"routes={len(rows)}")
for rel, roles, title in rows:
    print(f"{rel} | {roles} | {title}")
