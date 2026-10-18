"""Automatic first-deploy import with verified legacy handoff and live overlay."""
from __future__ import annotations

from contextlib import ExitStack, contextmanager
import fcntl
import hashlib
import io
import json
import os
import shutil
from pathlib import Path, PurePosixPath
import tempfile
import zipfile

from database import store
from database.deploy_backup import BackupError, MAX_ARCHIVE_BYTES, MAX_SOURCE_BYTES, _source_files, source_directory, create_snapshot
from database.runtime import native_connect, materialize, materialize_database

MARKER = ".cloudtix-postgres-active.json"
SUFFIXES = {".db", ".sqlite", ".sqlite3"}
# These exact empty states were verified in the user's 2026-10-18 09:27:58
# export and also match bootstrap defaults. No other missing file may be
# synthesized. This cannot reconstruct later changes in a lost container.
LEGACY_EMPTY_STATE_RECOVERY = {
    "channels.json": {},
    "ignore.json": {"guilds": {}},
}


def safe_name(name: str, *, legacy=False) -> str:
    path = PurePosixPath(name)
    if path.is_absolute() or not name or any(part in {"..", ".", ""} for part in name.split("/")) or "\\" in name or ":" in name:
        raise BackupError("Unsicherer Pfad im Migrationsarchiv.")
    # The original export stores sibling-service paths relative to the repo.
    if legacy and name.startswith("louckup/data/"):
        name = "louckup/" + name[len("louckup/data/"):]
    if legacy and name.startswith("statusbot/"):
        name = "legacy/" + name
    return name


def validate_legacy(payload: bytes) -> dict:
    if len(payload) > MAX_ARCHIVE_BYTES:
        raise BackupError("Altsystem-Archiv überschreitet das Größenlimit.")
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        entries = archive.infolist()
        if sum(entry.file_size for entry in entries) > MAX_SOURCE_BYTES:
            raise BackupError("Entpacktes Altsystem-Archiv überschreitet das Größenlimit.")
        if len({entry.filename for entry in entries}) != len(entries) or archive.testzip() is not None:
            raise BackupError("Altsystem-Archiv ist beschädigt oder enthält doppelte Namen.")
        metadata = json.loads(archive.read("umzug-info.json"))
        if metadata.get("archiv_version") != 2 or metadata.get("vollstaendig") is not True:
            raise BackupError("Altsystem hat kein vollständiges Umzugsarchiv geliefert.")
        names = {entry.filename for entry in entries if not entry.is_dir()} - {"umzug-info.json"}
        if set(metadata.get("sha256", {})) != names:
            raise BackupError("Dateiliste des Altsystems ist unvollständig.")
        destinations = set()
        for entry in entries:
            if entry.is_dir():
                continue
            relative = safe_name(entry.filename, legacy=True)
            if relative in destinations or (entry.external_attr >> 16) & 0o170000 == 0o120000:
                raise BackupError("Mehrdeutige Pfade oder Verknüpfungen im Altsystem-Archiv.")
            destinations.add(relative)
            if entry.filename != "umzug-info.json":
                if hashlib.sha256(archive.read(entry)).hexdigest() != metadata["sha256"][entry.filename]:
                    raise BackupError("Prüfsumme im Altsystem-Archiv stimmt nicht.")
        return metadata


def capture_legacy(url: str, token: str) -> dict:
    """Runs as Railway pre-deploy while the previous application is reachable."""
    from urllib.parse import urlsplit
    import httpx

    with store.transaction() as db:
        store.ensure_schema(db)
        if store.ready(db):
            return {"already_migrated": True}
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise BackupError("Eine gültige öffentliche HTTPS-Adresse ist für die automatische Übergabe erforderlich.")
    if not token:
        raise BackupError("DASHBOARD_API_KEY fehlt für die automatische Übergabe vom bisherigen Bot.")
    address = f"{parsed.scheme}://{parsed.netloc}/api/v1/admin/umzug/download"
    headers = {"Authorization": "Bearer " + token, "User-Agent": "CloudTIX-Deployment-Migration"}
    owner = next((value.strip() for value in os.getenv("OWNER_IDS", "").split(",") if value.strip().isdigit()), None)
    if owner:
        # Same authenticated service-to-service owner context as the dashboard
        # proxy; the existing Bearer secret remains mandatory.
        headers.update({"x-firewall-owner": "1", "x-firewall-actor": owner})
    with httpx.Client(timeout=120, follow_redirects=False) as client:
        with client.stream("GET", address, headers=headers) as response:
            if response.status_code != 200:
                raise BackupError("Der bisherige Bot hat kein Übergabearchiv geliefert; Deploy abgebrochen.")
            buffer = bytearray()
            for chunk in response.iter_bytes():
                buffer.extend(chunk)
                if len(buffer) > MAX_ARCHIVE_BYTES:
                    raise BackupError("Übergabearchiv überschreitet das Größenlimit.")
    payload = bytes(buffer)
    metadata = validate_legacy(payload)
    digest = hashlib.sha256(payload).hexdigest()
    with store.transaction() as db:
        store.database_lock(db, "migration")
        if store.ready(db):
            return {"already_migrated": True}
        db.execute("""INSERT INTO public.cloudtix_legacy_handoffs(scope,sha256,payload)
            VALUES (%s,%s,%s) ON CONFLICT(scope) DO UPDATE SET
            sha256=excluded.sha256,payload=excluded.payload,captured_at=now()""", (store.scope(), digest, payload))
        saved = bytes(db.execute("SELECT payload FROM public.cloudtix_legacy_handoffs WHERE scope=%s", (store.scope(),)).fetchone()[0])
        if hashlib.sha256(saved).hexdigest() != digest:
            raise BackupError("Gespeichertes Übergabearchiv hat eine abweichende Prüfsumme.")
    return {"captured": True, "files": len(metadata["sha256"])}


def image_of(db) -> tuple[bytes, dict]:
    """Produce a standalone image, preserving SQLite types, indexes and SQL."""
    target = native_connect(":memory:")
    try:
        db.backup(target)
        target.execute("PRAGMA user_version=" + str(target.execute("PRAGMA user_version").fetchone()[0]))
        # In-memory copies are standalone rollback-journal images, never WAL.
        payload = bytearray(target.serialize())
        payload[18:20] = b"\x01\x01"
        target.deserialize(bytes(payload))
        if target.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
            raise BackupError("Importierte SQLite-Datenbank ist beschädigt.")
        tables = target.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()
        counts = {}
        for (name,) in tables:
            identifier = '"' + name.replace('"', '""') + '"'
            counts[name] = target.execute(f"SELECT COUNT(*) FROM {identifier}").fetchone()[0]
        return bytes(payload), counts
    finally:
        target.close()


def _read_image(path):
    db = native_connect(path.as_uri() + "?mode=ro", uri=True)
    try:
        return image_of(db)
    finally:
        db.close()


def _extract_handoff(payload, destination):
    validate_legacy(payload)
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        for entry in archive.infolist():
            if entry.is_dir() or entry.filename == "umzug-info.json" or entry.filename.endswith(".lock"):
                continue
            path = destination / safe_name(entry.filename, legacy=True)
            materialize(path, archive.read(entry))


def _marker(root, state):
    materialize(root / MARKER, json.dumps({"scope": store.scope(), "state": state, "version": 1}).encode())


def _verify_marker(root):
    if (root / MARKER).exists():
        marker = json.loads((root / MARKER).read_text())
        if marker.get("scope") != store.scope():
            raise BackupError("Das Volume gehört zu einer anderen PostgreSQL-Service-Zuordnung.")
        return marker.get("state")
    return None


def _require_complete_legacy_volume(root, files):
    """A populated DB alone cannot prove that a lost handoff is replaceable.

    The generic inventory comes from the pre-migration export, without any
    exported contents or user-specific paths. Only the two verified empty
    legacy JSON states can be reconstructed; all other files are mandatory.
    """
    inventory = json.loads(Path(__file__).with_name("legacy_volume_inventory.json").read_text())
    names = {path.relative_to(root).as_posix() for path in files}
    required = set(inventory["databases"]) | set(inventory["state_files"])
    recoverable = sorted((required - names) & LEGACY_EMPTY_STATE_RECOVERY.keys())
    missing = sorted(required - names - LEGACY_EMPTY_STATE_RECOVERY.keys())
    if missing:
        raise BackupError(
            "Pre-Deploy-Übergabe fehlt und das Volume enthält nicht den vollständigen "
            "bekannten Altbestand. Fehlende Pflichtdateien: " + ", ".join(missing) +
            ". Alten Bot/Umzugsexport wiederherstellen; keine leeren Ersatzdaten importiert."
        )
    for name in inventory["state_files"]:
        if name in recoverable:
            continue
        data = (root / name).read_bytes()
        if not data:
            raise BackupError("Eine notwendige Zustandsdatei auf dem Volume ist leer: " + name)
        if name.endswith(".json"):
            try:
                json.loads(data)
            except (ValueError, UnicodeError):
                raise BackupError("Eine notwendige JSON-Zustandsdatei ist beschädigt: " + name) from None
    return recoverable


@contextmanager
def _file_lock(target):
    target.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(str(target) + ".lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(handle, fcntl.LOCK_UN)


def _restore_caches(root, db, *, recover_files=False):
    images = db.execute("SELECT path,sha256,size,revision FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY CASE WHEN path IN ('db/prefix.db','prefix.db') THEN 0 ELSE 1 END,path", (store.scope(),)).fetchall()
    verified = store.read_images(db, images)
    for path, digest, size, revision in images:
        payload = verified[path]
        name = safe_name(path)
        target = root / name
        if target.is_symlink() or not target.resolve().is_relative_to(root):
            raise BackupError("Unsicherer lokaler Cachepfad.")
        materialize_database(target, name, revision, digest, payload)
    files = db.execute("SELECT path,sha256,payload,authoritative FROM public.cloudtix_state_files WHERE scope=%s ORDER BY path", (store.scope(),)).fetchall()
    for path, digest, raw, authoritative in files:
        payload = bytes(raw)
        if hashlib.sha256(payload).hexdigest() != digest:
            raise BackupError("Eine PostgreSQL-Zustandsdatei hat eine ungültige Prüfsumme.")
        target = root / safe_name(path)
        if target.is_symlink() or not target.resolve().is_relative_to(root):
            raise BackupError("Unsicherer lokaler Zustandspfad.")
        with _file_lock(target):
            if authoritative or (not target.exists() and recover_files):
                materialize(target, payload)
            elif not target.exists():
                # A file deleted on an intact volume must not be resurrected.
                db.execute("DELETE FROM public.cloudtix_state_files WHERE scope=%s AND path=%s AND NOT authoritative", (store.scope(), path))
            else:
                # Uploads remain on the persistent volume. Refresh their mirror.
                current = target.read_bytes()
                current_digest = hashlib.sha256(current).hexdigest()
                if current_digest != digest:
                    db.execute("UPDATE public.cloudtix_state_files SET payload=%s,sha256=%s,updated_at=now() WHERE scope=%s AND path=%s", (current, current_digest, store.scope(), path))
    # Include files added since the first deploy, not just the old manifest.
    for target in _source_files(root):
        relative = target.relative_to(root).as_posix()
        if target.suffix.lower() in SUFFIXES or relative == MARKER:
            continue
        before = target.stat()
        data = target.read_bytes()
        after = target.stat()
        if (before.st_size, before.st_mtime_ns, before.st_ino) != (after.st_size, after.st_mtime_ns, after.st_ino):
            raise BackupError("Zustandsdatei änderte sich während der Dateisynchronisierung.")
        db.execute("""INSERT INTO public.cloudtix_state_files(scope,path,sha256,payload)
            VALUES (%s,%s,%s,%s) ON CONFLICT(scope,path) DO UPDATE SET
            payload=excluded.payload,sha256=excluded.sha256,updated_at=now()
            WHERE NOT cloudtix_state_files.authoritative AND cloudtix_state_files.sha256<>excluded.sha256""", (store.scope(), relative, hashlib.sha256(data).hexdigest(), data))


def activate() -> dict:
    """One atomic remote import, then refreshable local caches; never re-import."""
    from psycopg.types.json import Jsonb

    # Keep legacy writers frozen through remote commit and cache activation.
    with ExitStack() as source_locks:
        root = source_directory()
        recover_files = _verify_marker(root) != "ready"
        if recover_files:
            _marker(root, "pending")
        with store.transaction() as db:
            store.ensure_schema(db)
            store.database_lock(db, "migration")
            if store.ready(db):
                result = dict(db.execute("SELECT manifest FROM public.cloudtix_storage_migrations WHERE scope=%s", (store.scope(),)).fetchone()[0])
                result["already_migrated"] = True
            else:
                handoff = db.execute("SELECT sha256,payload FROM public.cloudtix_legacy_handoffs WHERE scope=%s", (store.scope(),)).fetchone()
                archive = bytes(handoff[1]) if handoff is not None else None
                if archive is not None and hashlib.sha256(archive).hexdigest() != handoff[0]:
                    raise BackupError("Übergabearchiv in Aiven ist beschädigt.")
                with tempfile.TemporaryDirectory(prefix="cloudtix-import-") as directory:
                    stage = Path(directory)
                    if archive is not None:
                        _extract_handoff(archive, stage)
                    # Freeze live legacy SQLite writers before overlaying their
                    # newest committed contents on top of the fresh handoff.
                    files = _source_files(root)
                    recovered_empty_state = []
                    if archive is None:
                        recovered_empty_state = _require_complete_legacy_volume(root, files)
                    snapshots = {}
                    for path in files:
                        if path.suffix.lower() in SUFFIXES:
                            live = native_connect(path, timeout=5)
                            source_locks.callback(live.close)
                            live.execute("BEGIN IMMEDIATE")
                            # Backup from a separate reader avoids backing up a
                            # connection holding its own write transaction.
                            snapshots[path] = _read_image(path)
                    for path in files:
                        relative = path.relative_to(root)
                        if relative.as_posix() == MARKER:
                            continue
                        target = stage / relative
                        if path in snapshots:
                            materialize(target, snapshots[path][0])
                        else:
                            before = path.stat()
                            data = path.read_bytes()
                            after = path.stat()
                            if (before.st_size, before.st_mtime_ns, before.st_ino) != (after.st_size, after.st_mtime_ns, after.st_ino):
                                raise BackupError("Zustandsdatei änderte sich während der Migration.")
                            materialize(target, data)
                    for name in recovered_empty_state:
                        # Never replace a file created after the inventory scan.
                        if (root / name).exists():
                            raise BackupError("Eine fehlende Zustandsdatei wurde inzwischen angelegt. Import erneut starten.")
                        materialize(stage / name, json.dumps(LEGACY_EMPTY_STATE_RECOVERY[name]).encode())
                    result = {"databases": 0, "tables": 0, "rows": 0, "files": 0,
                              "backend": "postgresql-sqlite-images", "manifest": {},
                              "import_source": "pre-deploy-and-volume" if archive is not None else "verified-existing-volume"}
                    if recovered_empty_state:
                        result["recovered_empty_state"] = recovered_empty_state
                        result["empty_state_source"] = "verified-empty-export-2026-10-18-092758"
                    for path in _source_files(stage):
                        relative = path.relative_to(stage).as_posix()
                        if path.suffix.lower() in SUFFIXES:
                            payload, counts = _read_image(path)
                            digest = hashlib.sha256(payload).hexdigest()
                            store.write_image(db, relative, payload)
                            saved = store.read_image(db, relative)
                            result["databases"] += 1
                            result["tables"] += len(counts)
                            result["rows"] += sum(counts.values())
                            result["manifest"][relative] = {"sha256": digest, "tables": counts}
                        else:
                            payload = path.read_bytes()
                            digest = hashlib.sha256(payload).hexdigest()
                            db.execute("INSERT INTO public.cloudtix_state_files(scope,path,sha256,payload) VALUES (%s,%s,%s,%s)", (store.scope(), relative, digest, payload))
                            saved = bytes(db.execute("SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path=%s", (store.scope(), relative)).fetchone()[0])
                            result["files"] += 1
                        if saved != payload:
                            raise BackupError("Aiven-Rückleseprüfung ist fehlgeschlagen. Import wird zurückgerollt.")
                    if not result["databases"] or not result["rows"]:
                        raise BackupError("Leere Migration wird nicht aktiviert.")
                    source_bytes = sum(path.stat().st_size for path in _source_files(stage))
                    if shutil.disk_usage(root).free < 2 * source_bytes + 64 * 1024 * 1024:
                        raise BackupError("Zu wenig freier Volume-Speicher für Erstsicherung und Rückfallkopien. Import wird zurückgerollt.")
                    # A verified fresh local recovery archive exists before
                    # any original SQLite path is replaced by a reference.
                    # The archive must be outside stage, or it would include
                    # its own growing bytes during the directory scan.
                    with tempfile.TemporaryDirectory(prefix="cloudtix-first-recovery-") as recovery_directory:
                        recovery_zip = Path(recovery_directory) / "first-import.zip"
                        create_snapshot(stage, recovery_zip)
                        recovery_data = recovery_zip.read_bytes()
                    recovery_digest = hashlib.sha256(recovery_data).hexdigest()
                    recovery_path = root / "backups" / "aiven-first-import" / (recovery_digest + ".zip")
                    materialize(recovery_path, recovery_data)
                    if recovery_path.read_bytes() != recovery_data:
                        raise BackupError("Lokale Rückfallsicherung konnte nicht bestätigt werden.")
                    result["recovery_archive"] = recovery_path.relative_to(root).as_posix()
                    db.execute("INSERT INTO public.cloudtix_storage_migrations(scope,version,manifest) VALUES (%s,1,%s)", (store.scope(), Jsonb(result)))
                    # Filesystem caches are rebuilt only after the remote commit.
        with store.transaction() as db:
            db.execute("SELECT pg_advisory_xact_lock(730196285)")
            store.database_lock(db, "migration")
            _restore_caches(root, db, recover_files=recover_files)
        _marker(root, "ready")
        return {key: value for key, value in result.items() if key != "manifest"}
