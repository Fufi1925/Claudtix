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
        print("[storage] Aiven nicht konfiguriert; bestehender SQLite-Start unverändert.")
        return 0
    from database.deploy_backup import BackupError, ConfigurationError, download_latest, run_before_start
    try:
        if args.before_start:
            result = run_before_start()
            print("[storage] Aiven-Sicherung verifiziert: " + json.dumps(result))
            print("[storage] Live-Backend bleibt SQLite auf dem bestehenden Volume. Keine Wiederherstellung ausgeführt.")
        else:
            backup_id = download_latest(args.download_latest)
            print(f"[storage] Sicherung {backup_id} verifiziert heruntergeladen. Keine Live-Daten verändert.")
    except (BackupError, ConfigurationError) as error:
        print(f"[storage] Start/Sicherung abgebrochen: {error}", file=sys.stderr)
        return 1
    except Exception as error:
        # libpq, paths and file contents must not leak into Railway logs.
        print(f"[storage] Start/Sicherung abgebrochen ({type(error).__name__}). Live-Daten nicht ersetzt.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
