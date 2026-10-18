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
        print(f"[migration] Pre-Deploy abgebrochen ({type(error).__name__}); bisheriger Datenstand wird nicht ersetzt.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
