"""Read an existing Aiven scope into local caches. Never create/migrate a scope."""
from pathlib import Path
import hashlib
import json
import os


class StorageSetupError(Exception):
    """An operator-readable message written by this module, without secrets."""


def resolve_scope(db):
    """Resolve the existing bot scope when the host's injected IDs are absent."""
    from database import store
    if os.getenv('CLOUDTIX_STORAGE_SCOPE') or (os.getenv('RAILWAY_ENVIRONMENT_ID') and os.getenv('RAILWAY_SERVICE_ID')):
        if not store.ready(db):
            raise StorageSetupError('Die im ENV-Block enthaltene Speicherzuordnung hat keinen vorhandenen Datenbestand. Ursprünglichen vollständigen Export verwenden.')
        return store.scope()
    rows = db.execute('''SELECT m.scope FROM public.cloudtix_storage_migrations m
        WHERE m.version=1 AND EXISTS (SELECT 1 FROM public.cloudtix_sqlite_images i WHERE i.scope=m.scope)
        ORDER BY m.scope LIMIT 101''').fetchall()
    scopes = [row[0] for row in rows]
    # Exact original service supplied by the owner in this repository's setup.
    # Prefer its existing record; never synthesize/migrate one on a PC.
    original = hashlib.sha256(b'28bd9b17-7cd6-4011-af9f-7ad642df7ed6:0f61839e-0fab-4073-b19d-aa3068d5c554').hexdigest()
    if original in scopes:
        selected = original
    elif len(scopes) == 1:
        selected = scopes[0]
    elif not scopes:
        raise StorageSetupError('Keine vorhandenen CloudTIX-Serverdaten in Aiven gefunden. Es wird kein leerer Ersatzbestand erstellt.')
    else:
        raise StorageSetupError('Mehrere verschiedene Aiven-Bestände gefunden. Der ENV-Block muss die ursprünglichen RAILWAY_ENVIRONMENT_ID und RAILWAY_SERVICE_ID enthalten; es wird kein Bestand geraten.')
    os.environ['CLOUDTIX_STORAGE_SCOPE'] = selected
    store.scope()  # Validate before any local path or runtime use.
    return selected


def configure(values, mode, *, base=None):
    base = base or Path('/var/lib/cloudtix/data')
    if mode == 'local':
        for key in ('AIVEN_DATABASE_URL', 'AIVEN_CA_CERT', 'RAILWAY_SERVICE_ID', 'RAILWAY_ENVIRONMENT_ID', 'CLOUDTIX_STORAGE_SCOPE'):
            os.environ.pop(key, None)
        root = base / 'local'
    elif mode == 'aiven':
        from database import store
        from database.postgres import connection
        from database.migration import safe_name
        from database.runtime import materialize, materialize_database

        # A single read-only snapshot: an incorrect environment/service ID fails
        # instead of creating a fresh production scope or starting with empty DBs.
        with connection(read_only=True) as db:
            db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
            selected = resolve_scope(db)
            root = base / ('aiven-' + selected)
            root.mkdir(parents=True, exist_ok=True)
            os.environ['DATA_DIR'] = str(root)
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
