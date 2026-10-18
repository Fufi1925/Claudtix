"""Pre-start recovery snapshots alongside the PostgreSQL-backed SQLite runtime.

Snapshots are never restored automatically. A stale ZIP must not overwrite the
newer volume. This module has no Discord/API imports or source-archive access.
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import sqlite3
import stat
import tempfile
import time
import zipfile

from database.postgres import connection

MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
MAX_SOURCE_BYTES = 256 * 1024 * 1024
KEEP_SNAPSHOTS = 3
SQLITE_SUFFIXES = {".db", ".sqlite", ".sqlite3"}
EXCLUDED_DIRECTORIES = {"backups", ".git", "__pycache__", "node_modules", ".next"}


class BackupError(RuntimeError):
    """Messages must never include file contents, credentials or SQL errors."""


def _mounted(root: Path) -> bool:
    if root == Path("/"):
        return False
    if os.path.ismount(root):
        return True
    # Bind mounts may share st_dev with their parent.
    try:
        lines = Path("/proc/self/mountinfo").read_text().splitlines()
        return any(line.split()[4].replace("\\040", " ").replace("\\134", "\\") == str(root) for line in lines)
    except OSError:
        return False


def source_directory() -> Path:
    raw = os.environ.get("DATA_DIR", "").strip()
    if not raw:
        raise BackupError("DATA_DIR fehlt. Bestehendes Railway-Volume zuerst prüfen.")
    root = Path(raw).resolve()
    if not root.is_dir() or root == Path("/"):
        raise BackupError("Das konfigurierte Datenverzeichnis fehlt oder ist ungültig.")
    if os.environ.get("RAILWAY_ENVIRONMENT_ID") and not _mounted(root):
        raise BackupError("DATA_DIR ist kein erkanntes Volume. Start ohne gesicherte Live-Daten abgebrochen.")
    # A nonstandard Louckup DB must be covered rather than silently omitted.
    lookup = os.environ.get("LOUCKUP_DB_PATH", "").strip()
    if lookup and not Path(lookup).resolve().is_relative_to(root):
        raise BackupError("LOUCKUP_DB_PATH liegt außerhalb von DATA_DIR; Volume-Konfiguration prüfen.")
    return root


def _source_files(root: Path) -> list[Path]:
    files = []
    total = 0
    def unreadable_directory(_error):
        raise BackupError("Ein Datenordner kann nicht vollständig gelesen werden.")

    for directory, dirs, names in os.walk(root, followlinks=False, onerror=unreadable_directory):
        base = Path(directory)
        dirs[:] = sorted(name for name in dirs if name not in EXCLUDED_DIRECTORIES)
        if any((base / name).is_symlink() for name in dirs):
            raise BackupError("Ein verknüpfter Datenordner ist nicht vollständig erfassbar.")
        for name in sorted(names):
            if name.startswith((".env", ".pg-cache-", ".json-", ".cloudtix-emojis-", ".cloudtix-emoji-retirement-")) or name.endswith((".lock", "-wal", "-shm", "-journal")):
                continue
            path = base / name
            if path.is_symlink() or not stat.S_ISREG(path.stat().st_mode):
                raise BackupError("Ein Datenpfad ist keine reguläre Datei; Sicherung abgebrochen.")
            total += path.stat().st_size
            if total > MAX_SOURCE_BYTES:
                raise BackupError("Live-Daten überschreiten das Sicherungslimit von 256 MiB.")
            files.append(path)
    return files


def _snapshot_sqlite(source: Path, destination: Path) -> tuple[int, int]:
    reader = sqlite3.connect(source.as_uri() + "?mode=ro", uri=True, timeout=5)
    try:
        writer = sqlite3.connect(destination)
        try:
            deadline = time.monotonic() + 30

            def progress(_status, _remaining, _total):
                if time.monotonic() > deadline:
                    raise BackupError("SQLite-Sicherung dauerte länger als 30 Sekunden.")

            # SQLite backup includes committed WAL pages without copying live journals.
            reader.backup(writer, pages=256, progress=progress, sleep=0.05)
            if writer.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
                raise BackupError("Eine SQLite-Kopie hat die Integritätsprüfung nicht bestanden.")
            tables = writer.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            ).fetchall()
            rows = 0
            for (name,) in tables:
                identifier = '"' + name.replace('"', '""') + '"'
                rows += writer.execute(f"SELECT COUNT(*) FROM {identifier}").fetchone()[0]
            return len(tables), rows
        finally:
            writer.close()
    finally:
        reader.close()


def create_snapshot(root: Path, target: Path, *, database_images=None) -> dict:
    """Read live files, write an isolated ZIP, verify every stored file hash."""
    files = _source_files(root)
    if database_images is not None:
        # Remote databases remain part of the snapshot even if a disposable
        # local reference was deleted. Never infer their contents from caches.
        files = sorted(set(files) | {root / name for name in database_images})
    manifest = {
        "format": "cloudtix-deploy-snapshot",
        "version": 1,
        "created_at": int(time.time()),
        "backend": "sqlite",
        "scope": "DATA_DIR",
        "cross_database_atomic": False,
        "files": {},
        "sqlite_databases": 0,
        "tables": 0,
        "rows": 0,
    }
    with tempfile.TemporaryDirectory(prefix="cloudtix-sqlite-copy-") as temp:
        with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
            for index, source in enumerate(files):
                relative = source.relative_to(root).as_posix()
                if relative == "cloudtix-snapshot.json":
                    raise BackupError("Reservierter Manifestname im Datenverzeichnis vorhanden.")
                if source.suffix.lower() in SQLITE_SUFFIXES:
                    snapshot = Path(temp) / f"{index}.db"
                    if database_images is None:
                        original = source
                    else:
                        if relative not in database_images:
                            raise BackupError("Lokale Datenbank fehlt im verbindlichen PostgreSQL-Katalog.")
                        original = Path(temp) / f"original-{index}.db"
                        original.write_bytes(database_images[relative])
                    tables, rows = _snapshot_sqlite(original, snapshot)
                    data = snapshot.read_bytes()
                    snapshot.unlink()
                    manifest["sqlite_databases"] += 1
                    manifest["tables"] += tables
                    manifest["rows"] += rows
                else:
                    # Do not silently back up a partially rewritten JSON/key/upload.
                    before = source.stat()
                    data = source.read_bytes()
                    after = source.stat()
                    if (before.st_ino, before.st_size, before.st_mtime_ns) != (after.st_ino, after.st_size, after.st_mtime_ns):
                        raise BackupError("Eine Zustandsdatei änderte sich während der Sicherung. Erneut starten.")
                manifest["files"][relative] = {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
                archive.writestr(relative, data)
                if target.stat().st_size > MAX_ARCHIVE_BYTES:
                    raise BackupError("Sicherungsarchiv überschreitet das Limit von 100 MiB.")
            if not manifest["sqlite_databases"] or not manifest["rows"]:
                raise BackupError("Keine befüllten Live-Datenbanken gefunden. Keine leere Sicherung als Migration verwenden.")
            archive.writestr("cloudtix-snapshot.json", json.dumps(manifest, ensure_ascii=False))
    target.chmod(0o600)
    if target.stat().st_size > MAX_ARCHIVE_BYTES:
        raise BackupError("Sicherungsarchiv überschreitet das Limit von 100 MiB.")
    verify_snapshot(target.read_bytes())
    return manifest


def verify_snapshot(payload: bytes) -> dict:
    """Validate a downloaded snapshot without extracting or executing anything."""
    import io

    if len(payload) > MAX_ARCHIVE_BYTES:
        raise BackupError("Ungültige Archivgröße.")
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        entries = archive.infolist()
        if len({entry.filename for entry in entries}) != len(entries):
            raise BackupError("Doppelte Namen im Sicherungsarchiv.")
        if sum(entry.file_size for entry in entries) > MAX_SOURCE_BYTES + 1024 * 1024:
            raise BackupError("Entpackte Sicherung überschreitet das Limit.")
        if archive.testzip() is not None:
            raise BackupError("Beschädigtes Sicherungsarchiv.")
        manifest = json.loads(archive.read("cloudtix-snapshot.json"))
        if manifest.get("format") != "cloudtix-deploy-snapshot" or manifest.get("version") != 1:
            raise BackupError("Unbekanntes Sicherungsformat.")
        expected = set(manifest["files"]) | {"cloudtix-snapshot.json"}
        if set(archive.namelist()) != expected:
            raise BackupError("Dateiliste und Sicherungsmanifest stimmen nicht überein.")
        for name, metadata in manifest["files"].items():
            from pathlib import PurePosixPath
            path = PurePosixPath(name)
            if path.is_absolute() or ".." in path.parts or "\\" in name or ":" in name:
                raise BackupError("Unsicherer Dateipfad in der Sicherung.")
            content = archive.read(name)
            if len(content) != metadata["bytes"] or hashlib.sha256(content).hexdigest() != metadata["sha256"]:
                raise BackupError("Dateiprüfsumme der Sicherung stimmt nicht.")
    return manifest


def _source_id() -> str:
    service = os.environ.get("RAILWAY_SERVICE_ID", "cloudtix-main")
    environment = os.environ.get("RAILWAY_ENVIRONMENT_ID", "local")
    return hashlib.sha256(f"{environment}:{service}".encode()).hexdigest()


def save_to_aiven(payload: bytes, manifest: dict) -> int:
    """One transaction, same-session lock, verify persisted bytes before rotation."""
    from psycopg.types.json import Jsonb

    source = _source_id()
    digest = hashlib.sha256(payload).hexdigest()
    # A lock shared by all deployments also serializes initial table creation.
    with connection() as db:
        db.execute("SELECT pg_advisory_xact_lock(730196284)")
        db.execute("""
            CREATE TABLE IF NOT EXISTS public.cloudtix_deploy_backups (
                id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                source_id TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                sha256 TEXT NOT NULL,
                manifest JSONB NOT NULL,
                payload BYTEA NOT NULL
            )
        """)
        backup_id = db.execute(
            "INSERT INTO public.cloudtix_deploy_backups(source_id,sha256,manifest,payload) VALUES (%s,%s,%s,%s) RETURNING id",
            (source, digest, Jsonb(manifest), payload),
        ).fetchone()[0]
        stored = bytes(db.execute("SELECT payload FROM public.cloudtix_deploy_backups WHERE id=%s", (backup_id,)).fetchone()[0])
        if hashlib.sha256(stored).hexdigest() != digest:
            raise BackupError("Die in Aiven gespeicherte Prüfsumme stimmt nicht.")
        db.execute(
            "DELETE FROM public.cloudtix_deploy_backups WHERE source_id=%s AND id NOT IN "
            "(SELECT id FROM public.cloudtix_deploy_backups WHERE source_id=%s ORDER BY id DESC LIMIT %s)",
            (source, source, KEEP_SNAPSHOTS),
        )
    return backup_id


def run_before_start() -> dict:
    root = source_directory()
    # Validate config before processing confidential files.
    from database.postgres import Settings
    Settings.from_environment()
    with tempfile.TemporaryDirectory(prefix="cloudtix-prestart-") as directory:
        target = Path(directory) / "live.zip"
        from database import runtime, store
        if runtime.enabled():
            # Freeze image writers while collecting one coherent, verified
            # snapshot. Avoid hundreds of high-latency per-SQLite PG calls.
            with store.transaction() as db:
                db.execute("SELECT pg_advisory_xact_lock(730196285)")
                if not store.ready(db):
                    raise BackupError("PostgreSQL-Import ist nicht abgeschlossen.")
                metadata = db.execute("SELECT path,sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY path", (store.scope(),)).fetchall()
                images = store.read_images(db, metadata)
                manifest = create_snapshot(root, target, database_images=images)
        else:
            manifest = create_snapshot(root, target)
        backup_id = save_to_aiven(target.read_bytes(), manifest)
    return {"backup_id": backup_id, "files": len(manifest["files"]), "databases": manifest["sqlite_databases"], "tables": manifest["tables"], "rows": manifest["rows"], "runtime_backend": "postgresql-sqlite-images"}


def download_latest(output: Path) -> int:
    """Explicit recovery download only; never restores over live data."""
    source = _source_id()
    with connection(read_only=True) as db:
        row = db.execute(
            "SELECT id,sha256,payload FROM public.cloudtix_deploy_backups WHERE source_id=%s ORDER BY id DESC LIMIT 1",
            (source,),
        ).fetchone()
    if row is None:
        raise BackupError("Keine Sicherung für diesen Railway-Service und diese Umgebung vorhanden.")
    payload = bytes(row[2])
    if hashlib.sha256(payload).hexdigest() != row[1]:
        raise BackupError("Die Prüfsumme der heruntergeladenen Sicherung stimmt nicht.")
    verify_snapshot(payload)
    # O_EXCL prevents overwriting or following a preexisting symlink.
    fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as handle:
        handle.write(payload)
        handle.flush()
        os.fsync(handle.fileno())
    return row[0]
