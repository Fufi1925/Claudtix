"""Build a tracked-source-only Wispbyte ZIP with no data, secrets or caches."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import runpy
import zipfile

ROOT = Path(__file__).resolve().parents[2]
BLOCKED = {".git", ".venv", ".lavalink-runtime", "__pycache__", "node_modules", ".next", "standalone", "jsondb", "instructions", "backups", "db", "data", "tests"}
SUFFIXES = {".db", ".sqlite", ".sqlite3", ".key", ".pem", ".p12", ".pfx", ".log", ".pyc", ".zip", ".exe"}


def allowed(name):
    p = Path(name)
    if not p.parts or p.is_absolute() or ".." in p.parts:
        return False
    if name == "hosting/wispbyte/.env.example":
        return True
    if any(part.startswith(".env") for part in p.parts) or p.suffix.lower() in SUFFIXES:
        return False
    if name == "bot/db/_db.py" or name.startswith("bot/data/cards/"):
        return p.suffix not in SUFFIXES
    if name.startswith("bot/tests/") and p.suffix in {".py", ".json", ".js"}:
        return True  # Existing owner-triggered isolated self-tests are a feature.
    if any(part in BLOCKED or part.startswith(".env") for part in p.parts) or p.suffix.lower() in SUFFIXES:
        return False
    if name in {"bot/ignore.json", "bot/channels.json"}:
        return False
    if p.parts[0] in {"bot", "louckup"} or name.startswith("hosting/wispbyte/"):
        return True
    # The bot renders its animated Discord banners from these exact files.
    if name.startswith("dashboard/public/"):
        return True
    return name in {"requirements-release.lock", "tools/aiven_deploy_backup.py", "tools/freeze_history.py", "WISPBYTE_SETUP.md", "FREE_HOSTING_VARIABLES.md", "FREE_HOSTING_LIMITATIONS.md"}


def build(output):
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    output.parent.mkdir(parents=True, exist_ok=True)
    manifest = {}
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for name in sorted(set(tracked)):
            source = ROOT / name
            if not name or not allowed(name) or not source.is_file() or source.is_symlink():
                continue
            content = source.read_bytes()
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o100755 if name.endswith(".sh") else 0o100644) << 16
            archive.writestr(info, content)
            manifest[name] = hashlib.sha256(content).hexdigest()
        # Preserve the tester's bounded source fixtures without uploading a
        # dashboard node_modules tree or any live state. Node itself must be
        # supplied by a compatible runtime; it is never downloaded implicitly.
        fixtures = runpy.run_path(str(ROOT / "bot/utils/self_test_sources.py"))
        with tempfile.TemporaryDirectory(prefix="cloudtix-free-package-") as folder:
            fixture_zip = Path(folder) / "self-test-sources.zip"
            fixtures["build"](ROOT, fixture_zip)
            archive.write(fixture_zip, "self-test-sources.zip")
        compiler = ROOT / "dashboard/node_modules/typescript/lib/typescript.js"
        if compiler.is_file() and not compiler.is_symlink():
            archive.write(compiler, "self-test-tooling/typescript.js")
        archive.writestr("hosting/wispbyte/source-manifest.json", json.dumps(manifest, sort_keys=True))
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    output.with_suffix(".zip.sha256").write_text(f"{digest}  {output.name}\n")
    return {"files": len(manifest), "zip_bytes": output.stat().st_size, "source_bytes": sum((ROOT / name).stat().st_size for name in manifest), "sha256": digest}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "artifacts/CloudTIX-Wispbyte-kostenlos.zip")
    print(json.dumps(build(parser.parse_args().output), indent=2))
