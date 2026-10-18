#!/usr/bin/env python3
"""Railway pre-deploy: capture the running old bot before its container exits."""
import os
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bot"))


def main():
    from database import store
    if not store.configured():
        print("[migration] Aiven nicht konfiguriert; kein Datenbankwechsel.")
        return 0
    try:
        from database.migration import capture_legacy
        domain = os.environ.get("RAILWAY_PUBLIC_DOMAIN", "").strip()
        url = ("https://" + domain) if domain else os.environ.get("NEXTAUTH_URL", "").strip()
        result = capture_legacy(url, os.environ.get("DASHBOARD_API_KEY", ""))
        print("[migration] Übergabe gesichert; bereits migriert: " + str(result.get("already_migrated", False)))
        return 0
    except Exception as error:
        # A failed deployment may already have stopped the old HTTP exporter.
        # Railway pre-deploy has no volume: only the guarded startup importer
        # can decide whether the complete existing volume is sufficient.
        print(f"[migration] HTTP-Übergabe nicht verfügbar ({type(error).__name__}). "
              "Start prüft den vollständigen Altbestand auf dem Volume; "
              "bei fehlenden Dateien bleibt der Import gesperrt.", file=sys.stderr)
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
