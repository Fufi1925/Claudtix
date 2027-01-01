"""PostgreSQL is authoritative for versioned SQLite images and state files.

The SQLite interpreter is retained for its existing SQL semantics. This is not
a native relational schema conversion: every original database is one durable
PostgreSQL record. There is never a write fallback to a local cache.
"""
from __future__ import annotations

import atexit
from collections import OrderedDict
from contextlib import contextmanager
import hashlib
import os
import re
from pathlib import Path
import tempfile
import threading
from urllib.parse import urlsplit

from database.postgres import Settings, ConfigurationError

_pool = None
_routing_pool = None
_read_pool = None
_security_pool = None
_certificate_directory = None
_lock = threading.Lock()
_file_session = threading.local()
_routing_images = OrderedDict()
_routing_image_bytes = 0
_routing_image_lock = threading.Lock()
_ROUTING_CACHE_BYTES = 4 * 1024 * 1024
_ROUTING_CACHE_ENTRIES = 64


def scope() -> str:
    explicit = os.getenv("CLOUDTIX_STORAGE_SCOPE", "").strip()
    if explicit:
        if not re.fullmatch(r"[a-f0-9]{64}", explicit):
            raise ConfigurationError("Ungültige CloudTIX-Speicherzuordnung.")
        return explicit
    return hashlib.sha256((os.getenv("RAILWAY_ENVIRONMENT_ID", "local") + ":" + os.getenv("RAILWAY_SERVICE_ID", "cloudtix-main")).encode()).hexdigest()


def configured() -> bool:
    return any(os.getenv(name, "").strip() for name in ("AIVEN_DATABASE_URL", "AIVEN_CA_CERT"))


def pool():
    return _get_pool(routing=False)


def routing_pool():
    """One reserved reader: storage lock queues cannot disable guild routing."""
    return _get_pool(routing=True)


def api_security_pool():
    """Reserve connections for short, atomic request-security statements."""
    return _get_pool(routing=False, security=True)


def snapshot_pool():
    """Readers can fetch a committed snapshot in one autocommit statement."""
    return _get_pool(routing=False, reading=True)


@contextmanager
def snapshot_connection(*, timeout=None):
    with snapshot_pool().connection(timeout=timeout) as db:
        previous = db.autocommit
        db.autocommit = True
        try:
            yield db
        finally:
            if not db.closed and not db.broken:
                db.autocommit = previous


@contextmanager
def read_connection():
    """Use general capacity when free, with separate capacity for readers."""
    from psycopg_pool import PoolTimeout, TooManyRequests
    lease = pool()
    db = None
    if lease.get_stats().get("pool_available", 0) > 0:
        try:
            db = lease.getconn(timeout=.01)
        except (PoolTimeout, TooManyRequests):
            pass  # The last free connection may have just been claimed.
    if db is None:
        with snapshot_pool().connection() as reader:
            yield reader
        return
    try:
        with db:
            yield db
    finally:
        lease.putconn(db)


def _get_pool(*, routing, reading=False, security=False):
    global _pool, _routing_pool, _read_pool, _security_pool, _certificate_directory
    with _lock:
        selected = _security_pool if security else _routing_pool if routing else _read_pool if reading else _pool
        if selected is not None and selected.abandoned_wait_queue:
            selected.close(timeout=0)
            selected = None
        if selected is None:
            from database.resilience import RecoveryPool, check_connection, configure_driver_logging
            configure_driver_logging()
            settings = Settings.from_environment()
            if _certificate_directory is None:
                _certificate_directory = tempfile.TemporaryDirectory(prefix="cloudtix-postgres-ca-")
                certificate = Path(_certificate_directory.name) / "ca.pem"
                certificate.write_text(settings.ca_certificate, encoding="ascii")
                certificate.chmod(0o600)
            certificate = Path(_certificate_directory.name) / "ca.pem"
            host = urlsplit(settings.url).hostname or ""
            # Enzonic's remote reads hold leases longer. Limit them separately
            # so extra reads cannot occupy writer or routing slots.
            readers = 3 if host.endswith(".db.enzonic.com") else 1
            size = 1 if routing else readers if reading else 3
            if os.getenv("CUSTOM_BOT_WORKER") == "true":
                # One server needs few connections; the main bot keeps the rest.
                readers, size = 1, 1 if routing or reading else 2
            application = "cloudtix-routing" if routing else "cloudtix-reading" if reading else "cloudtix-storage"
            if security:
                application = "cloudtix-api-security"
            selected = RecoveryPool(
                settings.url, min_size=int(security), max_size=size, timeout=2 if security else 5,
                max_waiting=64, reconnect_timeout=45,
                num_workers=2 if security else min(2, readers) if reading else 1, check=check_connection,
                kwargs={"sslmode": "verify-full", "sslrootcert": str(certificate),
                        "connect_timeout": 10, "keepalives": 1, "keepalives_idle": 15,
                        "keepalives_interval": 5, "keepalives_count": 2, "tcp_user_timeout": 15000,
                        "application_name": application, "autocommit": security or routing,
                        "options": "-c statement_timeout=30000 -c lock_timeout=15000"},
                open=True,
            )
            if security:
                _security_pool = selected
            elif routing:
                _routing_pool = selected
            elif reading:
                _read_pool = selected
            else:
                _pool = selected
        return selected


def shutdown():
    global _pool, _routing_pool, _read_pool, _security_pool, _certificate_directory
    with _lock:
        if _security_pool is not None:
            _security_pool.close()
            _security_pool = None
        if _read_pool is not None:
            _read_pool.close()
            _read_pool = None
        if _routing_pool is not None:
            _routing_pool.close()
            _routing_pool = None
        if _pool is not None:
            _pool.close()
            _pool = None
        if _certificate_directory is not None:
            _certificate_directory.cleanup()
            _certificate_directory = None
    clear_routing_cache()


def clear_routing_cache():
    global _routing_image_bytes
    with _routing_image_lock:
        _routing_images.clear()
        _routing_image_bytes = 0


atexit.register(shutdown)


def ensure_schema(db):
    db.execute("SELECT pg_advisory_xact_lock(730196285)")
    db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_storage_migrations (
        scope TEXT PRIMARY KEY, version INTEGER NOT NULL,
        completed_at TIMESTAMPTZ NOT NULL DEFAULT now(), manifest JSONB NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_sqlite_catalog (
        scope TEXT NOT NULL, path TEXT NOT NULL, PRIMARY KEY(scope,path))""")
    db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_sqlite_images (
        scope TEXT NOT NULL, path TEXT NOT NULL, revision BIGINT NOT NULL DEFAULT 1,
        sha256 TEXT NOT NULL, size BIGINT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(scope,path),
        FOREIGN KEY(scope,path) REFERENCES public.cloudtix_sqlite_catalog(scope,path))""")
    db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_sqlite_pages (
        scope TEXT NOT NULL, path TEXT NOT NULL, page INTEGER NOT NULL,
        payload BYTEA NOT NULL, PRIMARY KEY(scope,path,page),
        FOREIGN KEY(scope,path) REFERENCES public.cloudtix_sqlite_images(scope,path))""")
    db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_state_files (
        scope TEXT NOT NULL, path TEXT NOT NULL, sha256 TEXT NOT NULL,
        payload BYTEA NOT NULL, authoritative BOOLEAN NOT NULL DEFAULT false,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY(scope,path))""")
    db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_legacy_handoffs (
        scope TEXT PRIMARY KEY, sha256 TEXT NOT NULL, payload BYTEA NOT NULL,
        captured_at TIMESTAMPTZ NOT NULL DEFAULT now())""")


def ready(db) -> bool:
    row = db.execute("SELECT version FROM public.cloudtix_storage_migrations WHERE scope=%s", (scope(),)).fetchone()
    if row and row[0] != 1:
        raise RuntimeError("Unsupported CloudTIX storage version")
    return bool(row)


def database_lock(db, path: str):
    key = int.from_bytes(hashlib.sha256((scope() + ":" + path).encode()).digest()[:8], "big", signed=True)
    db.execute("SELECT pg_advisory_xact_lock(%s)", (key,))


def live_access_gate(db):
    # Startup refresh takes the exclusive counterpart. Otherwise a cache
    # rebuild could read metadata and pages from different writer revisions.
    db.execute("SELECT pg_advisory_xact_lock_shared(730196285)")


PAGE_BYTES = 4096


def read_image(db, path, *, expected=None):
    if expected is None:
        expected = db.execute("SELECT sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=%s", (scope(), path)).fetchone()
    if expected is None:
        raise RuntimeError("PostgreSQL database image is missing")
    digest, size = expected
    pages = db.execute("SELECT page,payload FROM public.cloudtix_sqlite_pages WHERE scope=%s AND path=%s ORDER BY page", (scope(), path)).fetchall()
    return _verified_image(pages, digest, size)


def image_metadata(db, scope_key, paths):
    """Fetch the migration version and all image revisions in one snapshot."""
    return db.execute("""SELECT requested.path, migration.version, image.revision, image.sha256, image.size
        FROM unnest(%s::text[]) AS requested(path)
        LEFT JOIN public.cloudtix_storage_migrations AS migration ON migration.scope=%s
        LEFT JOIN public.cloudtix_sqlite_images AS image
            ON image.scope=migration.scope AND image.path=requested.path""", (paths, scope_key)).fetchall()


def probe():
    """Check the authoritative PostgreSQL scope without opening a SQLite image."""
    with snapshot_connection(timeout=2) as db:
        return ready(db)


def routing_image(path):
    """Verified committed image, without a writer gate or database lock.

    Metadata and pages share a PostgreSQL MVCC snapshot. Writers update
    both in one transaction, so reading never needs their advisory lock.
    This reader neither writes nor falls back to local reference files.
    """
    scope_key = scope()
    with routing_pool().connection() as db:
        _, version, _, digest, size = image_metadata(db, scope_key, [path])[0]
        if version != 1:
            raise RuntimeError("PostgreSQL routing storage is not ready")
        if digest is None:
            raise RuntimeError("PostgreSQL routing database is missing")
        # Fresh authoritative metadata is mandatory on EVERY call. Only the
        # immutable, already verified bytes may be reused across snapshots.
        key = (scope_key, path)
        with _routing_image_lock:
            cached = _routing_images.get(key)
            if cached is not None and cached[:2] == (digest, size):
                payload = cached[2]
                if len(payload) != size or hashlib.sha256(payload).hexdigest() != digest:
                    raise RuntimeError("PostgreSQL routing cache failed integrity verification")
                _routing_images.move_to_end(key)
                return payload
        # On a miss fetch the current metadata and pages together. A commit
        # between the two statements must not pair an old digest with new pages.
        rows = db.execute("""SELECT image.sha256,image.size,page.page,page.payload
            FROM public.cloudtix_storage_migrations AS migration
            JOIN public.cloudtix_sqlite_images AS image ON image.scope=migration.scope
            LEFT JOIN public.cloudtix_sqlite_pages AS page ON page.scope=image.scope AND page.path=image.path
            WHERE migration.scope=%s AND migration.version=1 AND image.path=%s
            ORDER BY page.page""", (scope_key, path)).fetchall()
        if not rows:
            raise RuntimeError("PostgreSQL routing database is missing")
        digest, size, _, _ = rows[0]
        payload = _verified_image([(page, body) for _, _, page, body in rows if page is not None], digest, size)
        global _routing_image_bytes
        with _routing_image_lock:
            old = _routing_images.pop(key, None)
            if old is not None:
                _routing_image_bytes -= len(old[2])
            if len(payload) <= _ROUTING_CACHE_BYTES:
                _routing_images[key] = (digest, size, payload)
                _routing_image_bytes += len(payload)
            while _routing_image_bytes > _ROUTING_CACHE_BYTES or len(_routing_images) > _ROUTING_CACHE_ENTRIES:
                _, removed = _routing_images.popitem(last=False)
                _routing_image_bytes -= len(removed[2])
        return payload


def _verified_image(pages, digest, size):
    if [number for number, _ in pages] != list(range((size + PAGE_BYTES - 1) // PAGE_BYTES)):
        raise RuntimeError("PostgreSQL database pages are missing")
    payload = b"".join(bytes(value) for _, value in pages)
    if len(payload) != size or hashlib.sha256(payload).hexdigest() != digest:
        raise RuntimeError("PostgreSQL database image failed integrity verification")
    return payload


def read_images(db, metadata):
    """Bound transfers; caller uses a consistent snapshot or freezes writers."""
    result = {}
    # A count-only batch could download 32 MiB (64 MiB in bytea text format)
    # in one statement. Bound both image count and bytes on remote Aiven.
    budget = 1024 * 1024
    chunks, chunk, size = [], [], 0
    for row in metadata:
        if chunk and (len(chunk) >= 16 or size + row[2] > budget):
            chunks.append(chunk)
            chunk, size = [], 0
        chunk.append(row)
        size += row[2]
    if chunk:
        chunks.append(chunk)
    for chunk in chunks:
        groups = {row[0]: [] for row in chunk}
        if len(chunk) == 1 and chunk[0][2] > budget:
            path, _, length, *_ = chunk[0]
            pages = (length + PAGE_BYTES - 1) // PAGE_BYTES
            step = budget // PAGE_BYTES
            for first in range(0, pages, step):
                groups[path].extend(db.execute(
                    "SELECT page,payload FROM public.cloudtix_sqlite_pages WHERE scope=%s AND path=%s AND page>=%s AND page<%s ORDER BY page",
                    (scope(), path, first, min(first + step, pages)),
                ).fetchall())
            # Fetch out-of-range pages too: an extra page is corruption, not
            # something a bounded reader may silently ignore.
            groups[path].extend(db.execute(
                "SELECT page,payload FROM public.cloudtix_sqlite_pages WHERE scope=%s AND path=%s AND (page<0 OR page>=%s) ORDER BY page",
                (scope(), path, pages),
            ).fetchall())
        else:
            rows = db.execute("SELECT path,page,payload FROM public.cloudtix_sqlite_pages WHERE scope=%s AND path=ANY(%s) ORDER BY path,page", (scope(), list(groups))).fetchall()
            for path, page, payload in rows:
                groups[path].append((page, payload))
        for path, digest, size, *_ in chunk:
            result[path] = _verified_image(groups[path], digest, size)
    return result


def write_image(db, path, payload, *, previous=None):
    """Caller holds the per-database lock; metadata and changed pages commit together."""
    digest = hashlib.sha256(payload).hexdigest()
    changed = []
    for offset in range(0, len(payload), PAGE_BYTES):
        page = payload[offset:offset + PAGE_BYTES]
        if previous is None or page != previous[offset:offset + PAGE_BYTES]:
            changed.append((scope(), path, offset // PAGE_BYTES, page))
    with db.pipeline():
        db.execute("INSERT INTO public.cloudtix_sqlite_catalog(scope,path) VALUES (%s,%s) ON CONFLICT DO NOTHING", (scope(), path))
        revision = db.execute("""INSERT INTO public.cloudtix_sqlite_images(scope,path,sha256,size)
            VALUES (%s,%s,%s,%s) ON CONFLICT(scope,path) DO UPDATE SET
            sha256=excluded.sha256,size=excluded.size,revision=cloudtix_sqlite_images.revision+1,
            updated_at=now() RETURNING revision""", (scope(), path, digest, len(payload)))
        if changed:
            with db.cursor() as cursor:
                cursor.executemany("""INSERT INTO public.cloudtix_sqlite_pages(scope,path,page,payload)
                    VALUES (%s,%s,%s,%s) ON CONFLICT(scope,path,page) DO UPDATE SET payload=excluded.payload""", changed)
        db.execute("DELETE FROM public.cloudtix_sqlite_pages WHERE scope=%s AND path=%s AND page>=%s", (scope(), path, (len(payload) + PAGE_BYTES - 1) // PAGE_BYTES))
    return revision.fetchone()[0]


@contextmanager
def transaction():
    with pool().connection() as db:
        yield db


@contextmanager
def file_write_gate():
    """Acquire before filesystem locks; retain gate across commit + os.replace."""
    if getattr(_file_session, "db", None) is not None:
        yield
        return
    lease = pool()
    db = lease.getconn(timeout=20)
    try:
        db.execute("SELECT pg_advisory_lock_shared(730196285)")
        db.commit()
        _file_session.db = db
        yield
    finally:
        _file_session.db = None
        try:
            db.rollback()
            db.execute("SELECT pg_advisory_unlock_shared(730196285)")
            db.commit()
        except Exception:
            db.close()
        lease.putconn(db)


def save_file(path: str, data: bytes):
    digest = hashlib.sha256(data).hexdigest()
    active = getattr(_file_session, "db", None)
    @contextmanager
    def write_transaction():
        if active is not None:
            with active.transaction():
                yield active
        else:
            with transaction() as db:
                yield db
    with write_transaction() as db:
        live_access_gate(db)
        if not ready(db):
            raise RuntimeError("PostgreSQL import is incomplete")
        database_lock(db, "file:" + path)
        # Check under the SAME gate/lock as the write, never a local TTL/hash.
        # Verify matching bytes on PostgreSQL too, so a damaged payload with
        # a stale digest is repaired instead of mistaken for an unchanged file.
        current = db.execute("""SELECT sha256,authoritative,
            CASE WHEN sha256=%s THEN encode(sha256(payload),'hex') END
            FROM public.cloudtix_state_files WHERE scope=%s AND path=%s""",
            (digest, scope(), path)).fetchone()
        if current and current[1] and current[0] == digest and current[2] == digest:
            return
        db.execute("""INSERT INTO public.cloudtix_state_files(scope,path,sha256,payload,authoritative)
            VALUES (%s,%s,%s,%s,true) ON CONFLICT(scope,path) DO UPDATE SET
            sha256=excluded.sha256,payload=excluded.payload,authoritative=true,updated_at=now()""", (scope(), path, digest, data))
