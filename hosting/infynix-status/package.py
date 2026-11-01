"""Build a small upload bundle without credentials, databases or runtime files."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def package(output: Path, public_url: str | None = None, initial_tls: Path | None = None) -> dict:
    output.mkdir(parents=True, exist_ok=True)
    entries = {"start.py": (ROOT / "hosting/infynix-status/start.py").read_bytes(),
               "status-config.example.json": (ROOT / "hosting/infynix-status/status-config.example.json").read_bytes(),
               "README.txt": (ROOT / "hosting/infynix-status/README.md").read_bytes(),
               "requirements-host-unused.txt": b"# Installation is managed by start.py.\n",
               "requirements-status.txt": (ROOT / "statusbot/requirements.txt").read_bytes(),
               "constraints-status.txt": (ROOT / "requirements-release.lock").read_bytes()}
    if public_url:
        config = json.loads(entries["status-config.example.json"])
        config["STATUS_PUBLIC_URL"] = public_url
        entries["status-config.example.json"] = (json.dumps(config, indent=2) + "\n").encode()
    if initial_tls:
        if not public_url:
            raise ValueError("A private installation seed requires its public URL")
        for name in ("ca.pem", "ca-private-key.pem", "certificate.pem", "private-key.pem"):
            entries[".status-initial-tls/" + name] = (initial_tls / name).read_bytes()
    for path in sorted((ROOT / "statusbot").glob("*.py")):
        entries["statusbot/" + path.name] = path.read_bytes()
    for source, target in (("links.py", "public_links.py"), ("gateway_presence.py", "gateway_presence.py"), ("message_builder.py", "message_builder.py"), ("message_colors.py", "message_colors.py")):
        entries["statusbot/" + target] = (ROOT / "bot/utils" / source).read_bytes()
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    metadata = {"commit": commit, "branch": "kostenlos", "files": {name: hashlib.sha256(data).hexdigest() for name, data in entries.items()}}
    entries["release.json"] = (json.dumps(metadata, indent=2) + "\n").encode()
    archive = output / "CloudTIX-Status-Infynix.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as target:
        for name, data in entries.items():
            target.writestr(name, data)
    sha = hashlib.sha256(archive.read_bytes()).hexdigest()
    (output / "SHA256SUMS.txt").write_text(sha + "  " + archive.name + "\n")
    return {"archive": str(archive), "bytes": archive.stat().st_size, "sha256": sha, "files": len(entries), "commit": commit}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--public-url")
    parser.add_argument("--initial-tls", type=Path)
    args = parser.parse_args()
    print(json.dumps(package(args.output, args.public_url, args.initial_tls)))
