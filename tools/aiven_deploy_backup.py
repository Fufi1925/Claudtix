#!/usr/bin/env python3
"""Pre-start Aiven backup or an explicit, non-overwriting recovery download."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bot"))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--before-start", action="store_true")
    group.add_argument("--download-latest", type=Path, metavar="OUTPUT_ZIP")
    args = parser.parse_args()
    configured = any(os.environ.get(name, "").strip() for name in ("AIVEN_DATABASE_URL", "AIVEN_CA_CERT"))
    if args.before_start and not configured:
        marker = Path(os.environ.get("DATA_DIR", "/data")) / ".cloudtix-postgres-active.json"
        if marker.exists():
            print("[storage] PostgreSQL wurde aktiviert. Start ohne Aiven-Secrets abgebrochen.", file=sys.stderr)
            return 1
        print("[storage] Aiven nicht konfiguriert; bestehender SQLite-Start unverändert.")
        return 0
    from database.deploy_backup import BackupError, download_latest, run_before_start
    from database.postgres import ConfigurationError
    try:
        if args.before_start:
            from database.migration import activate
            migration = activate()
            print("[storage] PostgreSQL-Speicher aktiviert: " + json.dumps(migration))
            from database.runtime import install_if_enabled
            install_if_enabled()
            result = run_before_start()
            print("[storage] Aiven-Sicherung verifiziert: " + json.dumps(result))
            print("[storage] PostgreSQL ist verbindlicher Speicher; lokale SQLite-Dateien sind Caches. Kein ZIP-Rollback ausgeführt.")
        else:
            backup_id = download_latest(args.download_latest)
            print(f"[storage] Sicherung {backup_id} verifiziert heruntergeladen. Keine Live-Daten verändert.")
    except (BackupError, ConfigurationError) as error:
        print(f"[storage] Start/Sicherung abgebrochen: {error}", file=sys.stderr)
        return 1
    except Exception as error:
        # libpq, paths and file contents must not leak into the host logs.
        print(f"[storage] Start/Sicherung abgebrochen ({type(error).__name__}). Live-Daten nicht ersetzt.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
