"""Read-only migration preflight for an explicitly selected existing scope.

This never activates a new scope, restores a ZIP or writes to PostgreSQL.
Only verified local recovery references are materialized. Real startup/backup
remain separate, explicitly approved operations.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

from database import store
from database.postgres import ConfigurationError, connection
from database.migration import safe_name
from database.runtime import materialize, materialize_database, native_connect


def hydrate_existing_scope(root: Path) -> dict:
    if not os.getenv("CLOUDTIX_STORAGE_SCOPE"):
        raise ConfigurationError("CLOUDTIX_STORAGE_SCOPE des bisherigen Hauptbots fehlt; kein neuer Bestand wird angelegt.")
    selected = store.scope()
    if root.is_symlink():
        raise ConfigurationError("Ungültiges Datenverzeichnis.")
    root = root.resolve()
    if root == Path("/"):
        raise ConfigurationError("Ungültiges Datenverzeichnis.")
    with connection(read_only=True) as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        if not store.ready(db):
            raise ConfigurationError("Der ausgewählte bestehende Speicher ist nicht bereit. Kein leerer Ersatzbestand wird erstellt.")
        images = db.execute("SELECT path,sha256,size,revision FROM public.cloudtix_sqlite_images WHERE scope=%s", (selected,)).fetchall()
        if not images:
            raise ConfigurationError("Der bestehende Speicher enthält keine Datenbanken.")
        files = db.execute("SELECT path,sha256,octet_length(payload) FROM public.cloudtix_state_files WHERE scope=%s", (selected,)).fetchall()
        if sum(row[2] for row in images) + sum(row[2] for row in files) > 256 * 1024 * 1024:
            raise ConfigurationError("Daten überschreiten das bestehende 256-MiB-Sicherungsbudget; Kapazität vor einer Migration klären.")
        # Reject a whole migration rather than silently dropping Custom Bots.
        for row in images:
            relative, _digest, _size, _revision = row
            if relative == "db/custom_bots.db":
                local = native_connect(":memory:")
                try:
                    local.deserialize(store.read_images(db, [row])[relative])
                    if local.execute("SELECT 1 FROM custom_bots WHERE token_encrypted IS NOT NULL LIMIT 1").fetchone():
                        raise ConfigurationError("Aktive Custom-Bot-Konfiguration gefunden: Wispbyte erlaubt nur einen Bot je Server. Vollständige Migration gesperrt; bestehenden Host behalten.")
                finally:
                    local.close()
        def target(relative):
            path = root / safe_name(relative)
            if not path.resolve().is_relative_to(root) or path.is_symlink():
                raise ConfigurationError("Unsicherer lokaler Cachepfad.")
            return path
        # Validate every path before writing any local cache.
        for relative, *_ in images:
            target(relative)
        for relative, _digest, _size in files:
            target(relative)
        root.mkdir(parents=True, exist_ok=True)
        for relative, digest, _size, revision in images:
            payload = store.read_images(db, [(relative, digest, _size, revision)])[relative]
            materialize_database(target(relative), relative, revision, digest, payload)
        for relative, digest, size in files:
            payload = bytes(db.execute("SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path=%s", (selected, relative)).fetchone()[0])
            if len(payload) != size or hashlib.sha256(payload).hexdigest() != digest:
                raise ConfigurationError("Integritätsprüfung einer Zustandsdatei fehlgeschlagen.")
            materialize(target(relative), payload)
    materialize(root / ".cloudtix-postgres-active.json", json.dumps({"scope": selected, "state": "ready", "version": 1}).encode())
    return {"databases": len(images), "state_files": len(files), "remote_writes": 0}
