"""Read an existing Aiven scope into local caches. Never create/migrate a scope."""
from pathlib import Path
import hashlib
import json
import os


class StorageSetupError(Exception):
    """An operator-readable message written by this module, without secrets."""


def configure(values, mode, *, base=None):
    base = base or Path('/var/lib/cloudtix/data')
    if mode == 'local':
        for key in ('AIVEN_DATABASE_URL', 'AIVEN_CA_CERT', 'RAILWAY_SERVICE_ID', 'RAILWAY_ENVIRONMENT_ID'):
            os.environ.pop(key, None)
        root = base / 'local'
    elif mode == 'aiven':
        from database import store
        from database.postgres import connection
        from database.migration import safe_name
        from database.runtime import materialize, materialize_database

        root = base / ('aiven-' + store.scope())
        root.mkdir(parents=True, exist_ok=True)
        os.environ['DATA_DIR'] = str(root)
        # A single read-only snapshot: an incorrect environment/service ID fails
        # instead of creating a fresh production scope or starting with empty DBs.
        with connection(read_only=True) as db:
            db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
            if not store.ready(db):
                raise StorageSetupError('Unter dieser Service-/Environment-ID gibt es keinen migrierten Aiven-Bestand. Ursprüngliche IDs prüfen.')
            images = db.execute('SELECT path,sha256,size,revision FROM public.cloudtix_sqlite_images WHERE scope=%s', (store.scope(),)).fetchall()
            if not images:
                raise StorageSetupError('Aiven-Bestand enthält keine Datenbanken. Start abgebrochen.')
            payloads = store.read_images(db, images)
            for relative, digest, size, revision in images:
                name = safe_name(relative)
                target = root / name
                if not target.resolve().is_relative_to(root) or target.is_symlink():
                    raise ValueError('Unsicherer Cachepfad')
                materialize_database(target, name, revision, digest, payloads[relative])
            files = db.execute('SELECT path,sha256,payload FROM public.cloudtix_state_files WHERE scope=%s', (store.scope(),)).fetchall()
            for relative, digest, payload in files:
                target = root / safe_name(relative)
                if not target.resolve().is_relative_to(root) or target.is_symlink() or hashlib.sha256(bytes(payload)).hexdigest() != digest:
                    raise ValueError('Ungültige Zustandsdatei')
                materialize(target, bytes(payload))
        materialize(root / '.cloudtix-postgres-active.json', json.dumps({'scope': store.scope(), 'state': 'ready', 'version': 1}).encode())
        print('[Speicher] Bestehender Aiven-Bestand geprüft und lokal zwischengespeichert.', flush=True)
    else:
        raise ValueError('Speichermodus fehlt')
    root.mkdir(parents=True, exist_ok=True)
    os.environ['DATA_DIR'] = str(root)
    return root
