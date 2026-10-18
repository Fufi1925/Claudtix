#!/usr/bin/env python3
"""Verify a private legacy archive against a disposable LOCAL PostgreSQL.

No production URL is accepted. Prints counts only, never rows, table names,
tokens or connection strings. Removes all audit-scoped PostgreSQL records.
"""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import pickle
import sqlite3
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
import uuid
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bot"))


def rows_digest(rows):
    return Counter(hashlib.sha256(pickle.dumps(tuple(row), protocol=4)).digest() for row in rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", required=True, type=Path)
    args = parser.parse_args()
    url = os.environ.get("CLOUDTIX_TEST_POSTGRES_URL", "")
    certificate = os.environ.get("CLOUDTIX_TEST_CA", "")
    if urlsplit(url).hostname not in {"localhost", "127.0.0.1", "::1"} or not certificate:
        parser.error("A disposable LOCAL TLS PostgreSQL URL and CA are required")
    os.environ.pop("RAILWAY_ENVIRONMENT_ID", None)
    os.environ["RAILWAY_SERVICE_ID"] = "private-archive-audit-" + uuid.uuid4().hex
    os.environ["AIVEN_DATABASE_URL"] = url
    os.environ["AIVEN_CA_CERT"] = Path(certificate).read_text()
    os.environ.pop("LOUCKUP_DB_PATH", None)
    from database import runtime, store
    from database.migration import activate, safe_name, validate_legacy
    payload = args.archive.read_bytes()
    validate_legacy(payload)
    report = {"databases": 0, "tables": 0, "rows": 0, "state_files": 0, "typed_rows_equal": True, "indexes_and_schema_equal": True}
    try:
        with tempfile.TemporaryDirectory(prefix="cloudtix-private-audit-") as directory:
            root = Path(directory) / "volume"
            root.mkdir(mode=0o700)
            os.environ["DATA_DIR"] = str(root)
            with store.transaction() as db:
                store.ensure_schema(db)
                db.execute("INSERT INTO public.cloudtix_legacy_handoffs(scope,sha256,payload) VALUES (%s,%s,%s)", (store.scope(), hashlib.sha256(payload).hexdigest(), payload))
            activate()
            runtime.install_if_enabled()
            paths = []
            with zipfile.ZipFile(args.archive) as archive:
                for entry in archive.infolist():
                    if entry.is_dir() or entry.filename == "umzug-info.json" or entry.filename.endswith(".lock"):
                        continue
                    relative = safe_name(entry.filename, legacy=True)
                    data = archive.read(entry)
                    if Path(relative).suffix.lower() not in {".db", ".sqlite", ".sqlite3"}:
                        with store.transaction() as db:
                            stored = db.execute("SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path=%s", (store.scope(), relative)).fetchone()
                        assert stored and bytes(stored[0]) == data, "State-file contents differ"
                        report["state_files"] += 1
                        continue
                    source_path = Path(directory) / "source.db"
                    source_path.write_bytes(data)
                    source = runtime.native_connect(source_path)
                    target = sqlite3.connect(root / relative)
                    try:
                        original_schema = source.execute("SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name").fetchall()
                        imported_schema = target.execute("SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name").fetchall()
                        assert original_schema == imported_schema, "Schema differs"
                        tables = source.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()
                        for (name,) in tables:
                            identifier = '"' + name.replace('"', '""') + '"'
                            original = source.execute(f"SELECT * FROM {identifier}").fetchall()
                            imported = target.execute(f"SELECT * FROM {identifier}").fetchall()
                            assert rows_digest(original) == rows_digest(imported), "Typed row contents differ"
                            report["tables"] += 1
                            report["rows"] += len(original)
                        assert source.execute("PRAGMA user_version").fetchone() == target.execute("PRAGMA user_version").fetchone()
                        report["databases"] += 1
                        paths.append(relative)
                    finally:
                        source.close()
                        target.close()
            probe = "audit_probe_" + uuid.uuid4().hex
            for relative in paths:
                with sqlite3.connect(root / relative) as db:
                    db.execute(f'CREATE TABLE "{probe}"(value INTEGER PRIMARY KEY)')
                    db.execute(f'INSERT INTO "{probe}" VALUES (1)')
            # Remove all materialized copies. A fresh process must read Aiven's
            # PostgreSQL store, not local SQLite files or the old source ZIP.
            for relative in paths:
                (root / relative).unlink()
            script = """
import json,os,sqlite3,sys
from pathlib import Path
sys.path.insert(0,'bot')
from database.runtime import install_if_enabled
install_if_enabled()
paths=json.loads(sys.stdin.read())
for path in paths:
    with sqlite3.connect(Path(os.environ['DATA_DIR'])/path) as db:
        assert db.execute('SELECT value FROM "'+sys.argv[1]+'"').fetchone()[0]==1
print(len(paths))
"""
            process = subprocess.run([sys.executable, "-c", script, probe], input=json.dumps(paths), capture_output=True, text=True, cwd=Path(__file__).resolve().parents[1], timeout=120)
            assert process.returncode == 0, "Restart process verification failed"
            assert int(process.stdout.strip()) == report["databases"]
            report["databases_verified_after_restart_and_cache_deletion"] = int(process.stdout.strip())
            assert activate()["already_migrated"] is True
            report["repeat_deploy_did_not_reimport"] = True
            print(json.dumps(report))
    finally:
        sqlite3.connect = runtime.native_connect
        runtime._installed = False
        with store.transaction() as db:
            for table in ["cloudtix_storage_migrations", "cloudtix_sqlite_pages", "cloudtix_sqlite_images", "cloudtix_sqlite_catalog", "cloudtix_state_files", "cloudtix_legacy_handoffs"]:
                db.execute(f"DELETE FROM public.{table} WHERE scope=%s", (store.scope(),))
        store.shutdown()


if __name__ == "__main__":
    main()
