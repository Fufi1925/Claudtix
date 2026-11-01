"""Run the unmodified statusbot sources of the downloaded GitHub checkout."""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
from pathlib import Path
import sys


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--home", required=True, type=Path)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--runtime-ready", action="store_true")
    args = parser.parse_args()
    home, source = args.home.resolve(), args.source.resolve()
    spec = importlib.util.spec_from_file_location("status_host", source / "hosting/infynix-status/start.py")
    host = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(host)
    example = home / "status-config.example.json"
    if not example.exists():
        value = json.loads((source / "hosting/infynix-status/status-config.example.json").read_text())
        value["STATUS_PUBLIC_URL"] = os.getenv("STATUS_PUBLIC_URL") or "https://server.infynix.de:40277"
        with example.open("x") as handle:
            json.dump(value, handle, indent=2)
    config = host.configuration(home)
    os.environ.update(config)
    if not args.runtime_ready:
        python = host.install(home, source / "statusbot/requirements.txt", source / "requirements-release.lock")
        os.execv(str(python), [str(python), "-B", str(Path(__file__).resolve()), "--home", str(home), "--source", str(source), "--runtime-ready"])
    data = home / "status-data"
    if data.is_symlink():
        raise ValueError("Verknuepfter Datenordner wird nicht verwendet")
    data.mkdir(mode=0o700, exist_ok=True)
    os.environ["STATUS_DATA_DIR"] = str(data)
    os.environ["STATUS_STORAGE_MODE"] = "local"
    os.environ.setdefault("CLOUDTIX_EMOJI_SYNC", "true")
    paths = [str(source / "statusbot"), str(source / "bot/utils")]
    sys.path[:0] = paths
    from tls import prepare_local_tls, seed_local_tls
    seed_local_tls(data, home / ".status-initial-tls")
    files = prepare_local_tls(data, config["STATUS_PUBLIC_URL"])
    os.environ["STATUS_SSL_CERTFILE"] = files["certificate"]
    os.environ["STATUS_SSL_KEYFILE"] = files["key"]
    os.environ["PYTHONPATH"] = os.pathsep.join(paths)
    os.chdir(home)
    print("[CloudTIX Status] Vollstaendiger Statusbot aus GitHub; Konfiguration und Verlauf lokal beibehalten.", flush=True)
    print("[CloudTIX Status] Quelle: kostenlos / " + os.getenv("CLOUDTIX_STATUS_SOURCE_COMMIT", "unknown")[:12], flush=True)
    os.execv(sys.executable, [sys.executable, "-B", "-u", str(source / "statusbot/status_bot.py")])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
