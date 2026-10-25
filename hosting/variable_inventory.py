"""Document configuration NAMES from source, never environment values.

Handles literal Python/TypeScript reads, Python name lists/constants/simple
env-reader wrappers and Louckup's Pydantic settings. Runtime-computed names cannot
be exhaustively recovered statically and remain an explicitly stated boundary.
"""
from __future__ import annotations
import ast
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
VALID = re.compile(r"[A-Z][A-Z0-9_]+\Z")
CORE = {"TOKEN", "OWNER_IDS", "DASHBOARD_API_KEY", "AIVEN_DATABASE_URL", "AIVEN_CA_CERT", "CLOUDTIX_STORAGE_SCOPE", "CUSTOM_BOT_ENCRYPTION_KEY", "NEXTAUTH_URL", "PORT", "DATA_DIR", "CLOUDTIX_CUTOVER_APPROVED", "CLOUDTIX_VERCEL_ACTIVATED"}


def scan():
    refs = {}
    def record(name, source, line):
        if isinstance(name, str) and VALID.fullmatch(name):
            refs.setdefault(name, set()).add(f"{source}:{line}")
    paths = [*ROOT.joinpath("bot").rglob("*.py"), *ROOT.joinpath("louckup/louckup_app").rglob("*.py"), *ROOT.joinpath("statusbot").rglob("*.py"),
             *ROOT.joinpath("hosting/wispbyte").glob("*.py"), *ROOT.joinpath("dashboard/lib").rglob("*.ts"), *ROOT.joinpath("dashboard/app").rglob("*.ts"), *ROOT.joinpath("dashboard/app").rglob("*.tsx")]
    for path in paths:
        relative = path.relative_to(ROOT)
        if any(p in {"tests", "node_modules", "__pycache__", "data", "db"} for p in relative.parts): continue
        text = path.read_text()
        if path.suffix != ".py":
            for match in re.finditer(r"process\.env\.([A-Z][A-Z0-9_]+)", text): record(match[1], relative, text.count("\n", 0, match.start())+1)
            continue
        tree = ast.parse(text); names = {}
        def strings(node):
            if isinstance(node, ast.Constant) and isinstance(node.value, str): return {node.value}
            if isinstance(node, ast.Name): return names.get(node.id, set())
            if isinstance(node, (ast.Tuple, ast.List, ast.Set)): return set().union(*(strings(n) for n in node.elts)) if node.elts else set()
            return set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Assign):
                for target in node.targets:
                    if isinstance(target, ast.Name): names.setdefault(target.id, set()).update(strings(node.value))
            elif isinstance(node, (ast.For, ast.AsyncFor)) and isinstance(node.target, ast.Name):
                names.setdefault(node.target.id, set()).update(strings(node.iter))
        def getenv(node):
            return isinstance(node, ast.Call) and ast.unparse(node.func) in {"os.getenv", "os.environ.get"} and bool(node.args)
        wrappers = {}
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and getenv(node):
                for name in strings(node.args[0]): record(name, relative, node.lineno)
            elif isinstance(node, ast.Subscript) and ast.unparse(node.value) == "os.environ":
                for name in strings(node.slice): record(name, relative, node.lineno)
            elif isinstance(node, ast.FunctionDef):
                params = [arg.arg for arg in node.args.args]
                for child in ast.walk(node):
                    if getenv(child) and isinstance(child.args[0], ast.Name) and child.args[0].id in params:
                        wrappers.setdefault(node.name, set()).add(params.index(child.args[0].id))
            elif relative.as_posix() == "louckup/louckup_app/config.py" and isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id.startswith("louckup_"):
                record(node.target.id.upper(), relative, node.lineno)
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in wrappers:
                for index in wrappers[node.func.id]:
                    if len(node.args) > index:
                        for name in strings(node.args[index]): record(name, relative, node.lineno)
    for name in CORE - {"CLOUDTIX_VERCEL_ACTIVATED"}:
        refs.setdefault(name, set()).add("hosting/wispbyte/bootstrap.py")
    for name in {"CLOUDTIX_VERCEL_ACTIVATED", "NEXTAUTH_URL", "DASHBOARD_API_KEY", "NEXTAUTH_SECRET", "API_BASE_URL", "UNIVERSITY_DISCORD_CLIENT_ID", "UNIVERSITY_DISCORD_CLIENT_SECRET"}:
        refs.setdefault(name, set()).add("dashboard/scripts/vercel-preflight.cjs")
    return refs


def main():
    destination = ROOT / "hosting/variables.json"
    previous = {row["name"]:row for row in json.loads(destination.read_text())["variables"]} if destination.exists() else {}
    rows = []
    for name, locations in sorted(scan().items()):
        row = previous.get(name, {"name":name,"classification":"optional/Featurekonfiguration", "example":"EXISTING_CONFIGURATION", "redeploy":"Vercel: ja; Python: kontrollierter Neustart nach Freigabe", "shared":"identischer bestehender Wert bei gemeinsamer Verwendung; plattformspezifische URLs/Ports ausgenommen"})
        platforms = []
        if any(p.startswith(("bot/", "louckup/", "hosting/wispbyte/")) for p in locations): platforms.append("Wispbyte")
        if any(p.startswith("dashboard/") or "dashboard/scripts/" in p for p in locations): platforms.append("Vercel")
        if any(p.startswith("statusbot/") for p in locations): platforms.append("separater Statushost")
        secret = bool(re.search(r"TOKEN|SECRET|PASSWORD|API_KEY|_KEY$|DATABASE_URL|WEBHOOK_URL|CA_CERT", name)) and not name.startswith("NEXT_PUBLIC_")
        row.update(source=sorted(locations), platforms=platforms, secret=secret, example="EXISTING_PRIVATE_VALUE" if secret else "EXISTING_CONFIGURATION")
        rows.append(row)
    destination.write_text(json.dumps({"meaning":"Statisches Quellinventar von Namen/Fundstellen, KEINE Werte. Einfache dynamische Listen/Konstanten/Reader sowie Pydantic enthalten. Beliebig dynamische Namen können zusätzlich existieren. Nicht pauschal alle Runtime-/Featurewerte importieren.","variables":rows}, indent=2)+"\n")
    doc = ROOT / "FREE_HOSTING_VARIABLES.md"
    prefix = doc.read_text().split("## Vollständiges statisches Namensinventar")[0]
    table = "## Vollständiges statisches Namensinventar\n\nAutomatisch mit `python hosting/variable_inventory.py` erzeugt. Zweck und\nHerkunft jeder zusätzlichen Variable ergeben sich aus ihrer bestehenden Komponente;\nFundstellen, Klassifikation, Geheimhaltung, Gleichheit und Neustartregel sind\nzusätzlich im JSON erfasst. Optionale Werte weglassen, wenn das Feature unbenutzt ist.\n\n| Variable | Plattform / Zweck-Komponente | Art | Geheim? | Beispiel |\n|---|---|---|---|---|\n"
    for row in rows:
        table += f"| `{row['name']}` | {', '.join(row['platforms'])}: `{row['source'][0].split(':')[0]}` | {row['classification']} | {'ja' if row['secret'] else 'kein Secret; IDs intern halten'} | `{row['example']}` |\n"
    doc.write_text(prefix + table)
    print(json.dumps({"variables":len(rows),"environment_values_read":False}))


if __name__ == "__main__": main()
