#!/usr/bin/env python3
"""Read-only SQLite inventory and optional Aiven connectivity check.

No row contents, credentials or connection exception messages are printed.
This tool does not migrate data or change the running database backend.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "bot"))


def inventory(root: Path) -> dict:
    files = []
    errors = 0
    seen = set()
    for path in sorted(root.rglob("*")):
        if path.suffix.lower() not in {".db", ".sqlite", ".sqlite3"} or not path.is_file():
            continue
        relative = path.relative_to(root)
        if set(relative.parts) & {"backups", ".git", "node_modules", ".venv", "tests"}:
            continue
        resolved = path.resolve()
        if resolved in seen:
            continue
        seen.add(resolved)
        from database.runtime import database_size
        result = {"path": relative.as_posix(), "bytes": database_size(path)}
        try:
            # mode=ro sees committed WAL data; immutable=1 would ignore it.
            db = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True, timeout=5)
            try:
                db.execute("BEGIN")
                objects = db.execute(
                    "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name"
                ).fetchall()
                tables = []
                for kind, name, ddl in objects:
                    if kind != "table":
                        continue
                    quoted = '"' + name.replace('"', '""') + '"'
                    count = db.execute(f"SELECT COUNT(*) FROM {quoted}").fetchone()[0]
                    columns = db.execute(f"PRAGMA table_xinfo({quoted})").fetchall()
                    tables.append({
                        "table": name,
                        "rows": count,
                        "columns": len(columns),
                        "generated_columns": sum(column[6] != 0 for column in columns),
                        "virtual_table": "CREATE VIRTUAL TABLE" in (ddl or "").upper(),
                    })
                result.update({
                    "tables": tables,
                    "indexes": sum(kind == "index" for kind, _, _ in objects),
                    "triggers": sum(kind == "trigger" for kind, _, _ in objects),
                    "views": sum(kind == "view" for kind, _, _ in objects),
                })
            finally:
                db.close()
        except (sqlite3.Error, OSError) as error:
            result["error"] = type(error).__name__
            errors += 1
        files.append(result)
    return {"root": str(root), "databases": files, "errors": errors}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Read-only inventory of the actual data directory, e.g. /data")
    parser.add_argument("--check-aiven", action="store_true", help="Read-only PostgreSQL connection check")
    args = parser.parse_args()
    if not args.source and not args.check_aiven:
        parser.error("Specify --source and/or --check-aiven")
    report = {"migration_performed": False, "runtime_backend_changed": False}
    failed = False
    if args.source:
        root = args.source.resolve()
        if not root.is_dir():
            parser.error("Source directory does not exist")
        if (root / ".cloudtix-postgres-active.json").exists():
            from database.runtime import install_if_enabled
            install_if_enabled()
        report["source"] = inventory(root)
        failed = report["source"]["errors"] > 0
    if args.check_aiven:
        from database.postgres import ConfigurationError, connection
        try:
            with connection(read_only=True) as db:
                row = db.execute(
                    "SELECT current_setting('server_version'), pg_database_size(current_database())"
                ).fetchone()
                # This must describe the current session, not some other client.
                tls = db.execute("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()").fetchone()
                if not tls or not tls[0]:
                    raise ConfigurationError("Verbindung ist nicht TLS-verschlüsselt.")
                report["aiven"] = {"connected": True, "tls_verified": True, "version": row[0], "database_bytes": row[1]}
        except ConfigurationError as error:
            report["aiven"] = {"connected": False, "error": str(error)}
            failed = True
        except Exception as error:
            # libpq messages can contain hosts and credentials: print class only.
            report["aiven"] = {"connected": False, "error": type(error).__name__}
            failed = True
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
