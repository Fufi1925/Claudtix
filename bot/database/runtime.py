"""SQLite API backed by authoritative, transactionally locked PostgreSQL images.

Connections use a private SQLite interpreter. Reads refresh from PostgreSQL;
writes are acknowledged only after the PostgreSQL commit succeeds. Persistent
files are caches for discovery/export, never an offline write fallback.
"""
from __future__ import annotations

from collections import OrderedDict
from contextlib import nullcontext, contextmanager, ExitStack, closing
import hashlib
import json
import fcntl
import logging
import os
import re
from pathlib import Path
import sqlite3
import tempfile
import threading
from weakref import WeakValueDictionary
from urllib.parse import unquote, urlsplit, parse_qs

from database import store

native_connect = sqlite3.connect
_installed = False
_cache = OrderedDict()
_cache_size = 0
_cache_lock = threading.Lock()
_MAX_CACHE = 32 * 1024 * 1024
_database_guards = WeakValueDictionary()
_database_guards_lock = threading.Lock()
LOGGER = logging.getLogger(__name__)
_MISSING_IMAGE = object()


def _database_guard(scope, path):
    with _database_guards_lock:
        key = (scope, path)
        guard = _database_guards.get(key)
        if guard is None:
            guard = threading.Lock()
            _database_guards[key] = guard
        return guard


def enabled():
    return _installed


def _warm_images(names, scope):
    """Validate cached bytes against one current PostgreSQL snapshot."""
    if not store.configured():
        return None
    with _cache_lock:
        cached_paths = {path for key_scope, path, _ in _cache if key_scope == scope}
    if not cached_paths.issuperset(names):
        return None
    # Only the single autocommit metadata statement belongs on the security
    # pool. Never hold a security lease for cold page downloads or SQLite work.
    lease = (store.api_security_pool().connection()
             if len(names) == 1 and "db/firewall.db" in names
             else store.snapshot_connection())
    with lease as db:
        rows = store.image_metadata(db, scope, list(names))
    if store.scope() != scope:
        raise sqlite3.OperationalError("PostgreSQL scope changed during snapshot")
    result = {}
    for path, version, revision, digest, size in rows:
        if version != 1:
            raise sqlite3.OperationalError("PostgreSQL import is incomplete")
        payload = _cached(path, revision) if revision is not None else None
        if payload is None:
            return None  # The cold path verifies the current pages under repeatable read.
        if len(payload) != size or hashlib.sha256(payload).hexdigest() != digest:
            raise sqlite3.DatabaseError("Database snapshot digest mismatch")
        result[path] = revision, digest, payload
    return result


def _snapshot_images(names, scope, *, batch_images):
    cached = _warm_images(names, scope)
    if cached is not None:
        return {name: row[2] for name, row in cached.items()}
    images = {}
    with store.read_connection() as db:
        with db.pipeline():
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            ready = db.execute("SELECT version FROM public.cloudtix_storage_migrations WHERE scope=%s", (scope,))
            metadata = db.execute("SELECT path,revision,sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=ANY(%s)", (scope, names))
        version = ready.fetchone()
        if not version or version[0] != 1:
            raise sqlite3.OperationalError("PostgreSQL import is incomplete")
        rows = metadata.fetchall()
        pending = []
        for name, revision, digest, size in rows:
            payload = _cached(name, revision)
            if payload is None:
                pending.append((name, digest, size, revision))
            else:
                images[name] = payload
        if pending and batch_images:
            images.update(store.read_images(db, pending))
        for name, digest, size, _revision in pending:
            if not batch_images:
                images[name] = store.read_image(db, name, expected=(digest, size))
        for name, revision, digest, size in rows:
            payload = images[name]
            if len(payload) != size or hashlib.sha256(payload).hexdigest() != digest:
                raise sqlite3.DatabaseError("Database snapshot digest mismatch")
            _cached(name, revision, payload)
        missing = list(set(names) - images.keys())
        if missing and db.execute("SELECT 1 FROM public.cloudtix_sqlite_catalog WHERE scope=%s AND path=ANY(%s) LIMIT 1", (scope, missing)).fetchone():
            raise sqlite3.DatabaseError("Registered PostgreSQL database image is missing")
    if store.scope() != scope:
        raise sqlite3.OperationalError("PostgreSQL scope changed during snapshot")
    return images


@contextmanager
def read_snapshots(paths, *, batch_images=False):
    """One fresh committed read for a related group of dashboard queries.

    No writer lease, TTL or local fallback for managed data. Call from a
    worker thread; all returned native SQLite interpreters are query-only.
    """
    paths = list(dict.fromkeys(map(os.fspath, paths)))
    managed = {path: managed_path(path) for path in paths} if _installed else {}
    names = list({item[0] for item in managed.values() if item is not None})
    images = _snapshot_images(names, store.scope(), batch_images=batch_images) if names else {}
    with ExitStack() as stack:
        result = {}
        for path in paths:
            item = managed.get(path)
            if item is not None:
                db = native_connect(":memory:")
                stack.enter_context(closing(db))
                if item[0] in images:
                    db.deserialize(images[item[0]])
            elif Path(path).is_file():
                db = stack.enter_context(closing(native_connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True)))
            else:
                result[path] = None
                continue
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA query_only=ON")
            result[path] = db
        yield result


def managed_path(database, *, uri=False):
    value = os.fsdecode(database)
    if value == ":memory:" or value == "":
        return None
    if uri and value.startswith("file:"):
        parsed = urlsplit(value)
        if parsed.netloc not in {"", "localhost"}:
            raise sqlite3.OperationalError("Remote SQLite URI is unsupported")
        if parse_qs(parsed.query).get("mode") == ["memory"]:
            return None
        value = unquote(parsed.path)
    absolute = Path(value).resolve()
    root = Path(os.environ["DATA_DIR"]).resolve()
    if absolute.is_relative_to(root):
        relative = absolute.relative_to(root)
        if "backups" in relative.parts:
            return None
        return relative.as_posix(), absolute
    # Known legacy paths may be opened before storage.py links them.
    bot = Path(__file__).resolve().parents[1]
    if absolute.is_relative_to(bot):
        relative = absolute.relative_to(bot)
        if "backups" not in relative.parts and (
            relative.parts[0] == "db" or len(relative.parts) == 1
        ) and absolute.suffix.lower() in {".db", ".sqlite", ".sqlite3"}:
            return relative.as_posix(), root / relative
    return None


def file_path(path):
    root = Path(os.environ["DATA_DIR"]).resolve()
    absolute = Path(path).resolve()
    if absolute.is_relative_to(root) and "backups" not in absolute.relative_to(root).parts:
        return absolute.relative_to(root).as_posix()
    return None


def write_file_before_local(path, data: bytes):
    if _installed and (relative := file_path(path)) is not None:
        store.save_file(relative, data)


def file_write_gate(path):
    return store.file_write_gate() if _installed and file_path(path) is not None else nullcontext()


def restore_payload(path, payload: bytes) -> bool:
    """Explicit restore into the authoritative store; never a cache-only import."""
    if not _installed:
        return False
    relative = file_path(path)
    if relative is None:
        return False
    destination = Path(path).resolve()
    if destination.suffix.lower() in {".db", ".sqlite", ".sqlite3"}:
        from database.migration import image_of
        source = native_connect(":memory:")
        try:
            normalized = bytearray(payload)
            if normalized[:16] != b"SQLite format 3\x00":
                raise sqlite3.DatabaseError("Restore source is not a SQLite database")
            normalized[18:20] = b"\x01\x01"
            source.deserialize(bytes(normalized))
            image, _ = image_of(source)
        finally:
            source.close()
        with store.transaction() as db:
            store.live_access_gate(db)
            if not store.ready(db):
                raise sqlite3.OperationalError("PostgreSQL import is incomplete")
            store.database_lock(db, relative)
            revision = store.write_image(db, relative, image)
        materialize_database(destination, relative, revision, hashlib.sha256(image).hexdigest(), image)
    else:
        store.save_file(relative, payload)
        materialize(destination, payload)
    return True


def _cached(path, revision, payload=None):
    global _cache_size
    key = (store.scope(), path, revision)
    with _cache_lock:
        if payload is None:
            result = _cache.get(key)
            if result is not None:
                _cache.move_to_end(key)
            return result
        # Keep one immutable revision per image. Open transactions already
        # own their bytes; retaining superseded cache entries only evicts
        # useful images and increases re-downloads under frequent writes.
        for old in list(_cache):
            if old[:2] == key[:2] and old != key:
                _cache_size -= len(_cache.pop(old))
        if key not in _cache and len(payload) <= _MAX_CACHE:
            _cache[key] = payload
            _cache_size += len(payload)
            while _cache_size > _MAX_CACHE:
                _, removed = _cache.popitem(last=False)
                _cache_size -= len(removed)
        return payload


def release_image_cache():
    """Discard only verified read copies; active transactions retain their own pages."""
    global _cache_size
    with _cache_lock:
        _cache.clear()
        _cache_size = 0


def empty_image():
    db = native_connect(":memory:")
    try:
        db.execute("PRAGMA user_version=0")
        return db.serialize()
    finally:
        db.close()


def materialize(path: Path, payload: bytes):
    """Refresh a non-authoritative discovery/export cache atomically."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".pg-cache-", delete=False) as handle:
            temporary = handle.name
            os.chmod(temporary, 0o600)
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)


def materialize_reference(path, relative, revision, digest, size):
    # Intentionally NOT a SQLite database: an old image must fail closed,
    # rather than acknowledge writes into a stale local copy after rollback.
    reference = {"scope": store.scope(), "path": relative, "revision": revision, "sha256": digest, "bytes": size}
    materialize(path, b"CLOUDTIX_POSTGRESQL_REFERENCE_V1\n" + json.dumps(reference).encode())


def materialize_database(path, relative, revision, digest, payload):
    # Keep a valid, private SQLite recovery copy outside the legacy live
    # paths. Old images cannot accidentally write into it on rollback.
    root = Path(os.environ["DATA_DIR"]).resolve()
    locks = root / "backups" / "pg-cache-locks"
    locks.mkdir(parents=True, exist_ok=True)
    lock_path = locks / hashlib.sha256(relative.encode()).hexdigest()
    descriptor = os.open(lock_path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(descriptor, "a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        try:
            legacy_sqlite = False
            try:
                raw = path.read_bytes()
                legacy_sqlite = raw.startswith(b"SQLite format 3\x00")
                prefix = b"CLOUDTIX_POSTGRESQL_REFERENCE_V1\n"
                current = json.loads(raw[len(prefix):]) if raw.startswith(prefix) else {}
                if not isinstance(current, dict):
                    current = {}
                if current.get("scope") == store.scope() and int(current.get("revision", 0)) > revision:
                    return  # A newer writer already published its recovery copy.
            except (OSError, ValueError, TypeError, OverflowError):
                pass
            if legacy_sqlite:
                # The full first-import recovery ZIP already exists and PG is
                # committed. Fence legacy startup before a later shadow copy
                # can fail, especially for its first db/prefix.db access.
                materialize_reference(path, relative, revision, digest, len(payload))
            recovery = root / "backups" / "pg-current" / relative
            materialize(recovery, payload)
            materialize_reference(path, relative, revision, digest, len(payload))
        finally:
            fcntl.flock(handle, fcntl.LOCK_UN)


def database_size(path):
    return database_sizes([path])[path]


def database_sizes(paths):
    managed = {path: managed_path(path) for path in paths} if _installed else {}
    remote = {}
    names = [entry[0] for entry in managed.values() if entry is not None]
    if names:
        with store.transaction() as db:
            remote = dict(db.execute("SELECT path,size FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=ANY(%s)", (store.scope(), names)).fetchall())
    result = {}
    for path in paths:
        entry = managed.get(path)
        result[path] = remote[entry[0]] if entry and entry[0] in remote else os.path.getsize(path)
    return result


# These PRAGMAs inspect schema/header values without changing a database.
# Keep setters, unknown commands and multi-statements on the locked write path.
_READ_PRAGMA = re.compile(
    r"\s*PRAGMA\s+(?:(?:main|temp)\.)?"
    r"(?:(?:schema_version|user_version|application_id|page_count|freelist_count|database_list|compile_options)"
    r"|(?:table_info|table_xinfo|index_list|index_info|index_xinfo|foreign_key_list)\s*"
    r"\(\s*(?:[A-Za-z_][A-Za-z0-9_]*|\"[^\"]*\"|'[^']*'|`[^`]*`|\[[^\]]*\])\s*\))"
    r"\s*;?\s*\Z", re.IGNORECASE,
)
_LOCAL_FOREIGN_KEYS = re.compile(
    r"\s*PRAGMA\s+(?:main\.)?foreign_keys(?:\s*=\s*(?:ON|OFF|TRUE|FALSE|0|1))?\s*;?\s*\Z",
    re.IGNORECASE,
)


def read_only_statement(sql):
    return isinstance(sql, str) and (re.match(r'\s*SELECT\b', sql, re.IGNORECASE) is not None or _READ_PRAGMA.fullmatch(sql) is not None)


class Cursor(sqlite3.Cursor):
    def execute(self, sql, parameters=()):
        self._buffer = []
        self._offset = 0
        def run():
            super(Cursor, self).execute(sql, parameters)
            if self.description is not None:
                self._buffer = super(Cursor, self).fetchall()
        self.connection._operation(run, read_only=read_only_statement(sql),
                                   connection_local=isinstance(sql,str) and _LOCAL_FOREIGN_KEYS.fullmatch(sql) is not None)
        return self

    def executemany(self, sql, parameters):
        self._buffer = []
        self._offset = 0
        self.connection._operation(lambda: super(Cursor, self).executemany(sql, parameters))
        return self

    def executescript(self, script):
        self._buffer = []
        self._offset = 0
        if self.connection.in_transaction:
            self.connection.commit()
        def run():
            super(Cursor, self).executescript(script)
            if self.description is not None:
                self._buffer = super(Cursor, self).fetchall()
        self.connection._operation(run)
        return self

    def fetchone(self):
        if self._offset >= len(self._buffer):
            return None
        row = self._buffer[self._offset]
        self._offset += 1
        return row

    def fetchmany(self, size=None):
        size = self.arraysize if size is None else size
        if size < 0:
            return self.fetchall()
        result = self._buffer[self._offset:self._offset + size]
        self._offset += len(result)
        return result

    def fetchall(self):
        result = self._buffer[self._offset:]
        self._offset = len(self._buffer)
        return result

    def __iter__(self):
        return self

    def __next__(self):
        row = self.fetchone()
        if row is None:
            raise StopIteration
        return row


class Connection(sqlite3.Connection):
    def __init__(self, path, cache_path, *, timeout=5, isolation_level="", check_same_thread=True, readonly=False, **kwargs):
        super().__init__(":memory:", timeout=timeout, isolation_level=isolation_level,
                         check_same_thread=check_same_thread, **kwargs)
        self._path = path
        self._scope = store.scope()
        self._cache_path = cache_path
        self._readonly = readonly
        self._timeout = timeout
        self._local_guard = None
        self._postgres = None
        self._lease_pool = None
        self._revision = None
        self._original_hash = None
        self._original_image = None
        self._closed = False
        self._mutex = threading.RLock()

    def _acquire(self):
        if store.scope() != self._scope:
            raise sqlite3.OperationalError("PostgreSQL scope changed; open a new connection")
        if self._postgres is not None:
            return
        # Queue local contenders before borrowing PostgreSQL connections.
        # Otherwise three waiters for one image can consume the pool while
        # its owner needs another database to finish its transaction.
        guard = _database_guard(self._scope, self._path)
        if not guard.acquire(timeout=max(0, self._timeout)):
            raise sqlite3.OperationalError("database is locked")
        try:
            self._lease_pool = store.pool()
            db = self._lease_pool.getconn(timeout=20)
        except BaseException:
            guard.release()
            raise
        try:
            # Queue the ordered lock/metadata commands in one network flight.
            # Locks still remain held until this SQLite transaction commits.
            with db.pipeline():
                store.live_access_gate(db)
                ready = db.execute("SELECT version FROM public.cloudtix_storage_migrations WHERE scope=%s", (store.scope(),))
                store.database_lock(db, self._path)
                metadata = db.execute("SELECT revision,sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=%s", (store.scope(), self._path))
            version = ready.fetchone()
            if not version or version[0] != 1:
                raise sqlite3.OperationalError("PostgreSQL import is incomplete")
            row = metadata.fetchone()
            if row is None:
                known = db.execute("SELECT 1 FROM public.cloudtix_sqlite_catalog WHERE scope=%s AND path=%s", (store.scope(), self._path)).fetchone()
                if known:
                    raise sqlite3.DatabaseError("A registered PostgreSQL database image is missing; refusing an empty replacement")
                if self._readonly:
                    raise sqlite3.OperationalError("Database does not exist")
                payload = empty_image()
                digest = hashlib.sha256(payload).hexdigest()
                store.write_image(db, self._path, payload)
                row = (1, digest, len(payload))
                _cached(self._path, 1, payload)
            revision, digest, size = row
            payload = _cached(self._path, revision)
            if payload is None:
                try:
                    payload = store.read_image(db, self._path, expected=(digest, size))
                except RuntimeError:
                    raise sqlite3.DatabaseError("PostgreSQL database image failed integrity verification") from None
                _cached(self._path, revision, payload)
            # Always verify a reused cache against the authoritative digest too.
            if hashlib.sha256(payload).hexdigest() != digest:
                raise sqlite3.DatabaseError("Database cache digest mismatch")
            if self._revision != revision:
                super().deserialize(payload)
                # Serialized disk WAL databases must become standalone memory DBs.
                self._revision = revision
            if self._readonly:
                super().execute("PRAGMA query_only=ON")
            self._original_hash = digest
            self._original_image = payload
            self._postgres = db
            self._local_guard = guard
        except BaseException:
            try:
                db.rollback()
            finally:
                try:
                    self._lease_pool.putconn(db)
                finally:
                    guard.release()
            raise

    def _release(self, *, commit):
        db, self._postgres = self._postgres, None
        if db is None:
            return
        guard, self._local_guard = self._local_guard, None
        returned = False
        try:
            if commit:
                payload = super().serialize()
                digest = hashlib.sha256(payload).hexdigest()
                if digest != self._original_hash:
                    revision = store.write_image(db, self._path, payload, previous=self._original_image)
                else:
                    revision = self._revision
                db.commit()
                self._revision = revision
                _cached(self._path, revision, payload)
                # The authoritative commit is complete. A slow local fsync or
                # cache-file lock must not keep a PostgreSQL slot occupied.
                returned = True
                self._lease_pool.putconn(db)
                # Cache writes happen after durable commit. A full disk must not
                # turn a successful remote commit into a misleading SQL failure.
                try:
                    if digest != self._original_hash or not self._cache_path.exists():
                        materialize_database(self._cache_path, self._path, revision, digest, payload)
                except Exception:
                    LOGGER.warning("PostgreSQL write committed; local discovery cache could not be refreshed")
            else:
                db.rollback()
                self._revision = None
        except BaseException:
            self._revision = None
            if not returned:
                db.rollback()
            raise
        finally:
            # Only an active transaction needs its previous page image.
            # Closed/idle connections must not pin old revisions outside the cache.
            self._original_image = None
            try:
                if not returned:
                    self._lease_pool.putconn(db)
            finally:
                if guard is not None:
                    guard.release()

    def _read_image(self):
        cached = _warm_images([self._path], self._scope)
        if cached is not None:
            return cached[self._path]
        with store.read_connection() as db:
            with db.pipeline():
                db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
                ready = db.execute("SELECT version FROM public.cloudtix_storage_migrations WHERE scope=%s", (self._scope,))
                metadata = db.execute("SELECT revision,sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=%s", (self._scope, self._path))
            version = ready.fetchone()
            if not version or version[0] != 1:
                raise sqlite3.OperationalError("PostgreSQL import is incomplete")
            row = metadata.fetchone()
            if row is None:
                # Missing registered images must still fail closed. A genuinely
                # new database uses the established writer/create path below.
                known = db.execute("SELECT 1 FROM public.cloudtix_sqlite_catalog WHERE scope=%s AND path=%s", (self._scope, self._path)).fetchone()
                if known:
                    raise sqlite3.DatabaseError("A registered PostgreSQL database image is missing; refusing an empty replacement")
                return None
            revision, digest, size = row
            payload = _cached(self._path, revision)
            if payload is None:
                try:
                    payload = store.read_image(db, self._path, expected=(digest, size))
                except RuntimeError:
                    raise sqlite3.DatabaseError("PostgreSQL database image failed integrity verification") from None
            if len(payload) != size or hashlib.sha256(payload).hexdigest() != digest:
                raise sqlite3.DatabaseError("Database cache digest mismatch")
        return revision, digest, payload

    def _read_operation(self, operation):
        """Read a verified committed MVCC image without taking a writer lock.

        Explicit SQLite transactions keep the existing locked path. Every
        independent SELECT checks authoritative metadata, never a TTL cache.
        The PostgreSQL lease ends before local evaluation/fetching begins.
        """
        if store.scope() != self._scope:
            raise sqlite3.OperationalError("PostgreSQL scope changed; open a new connection")
        image = self._read_image()
        if image is None:
            return _MISSING_IMAGE
        revision, digest, payload = image
        _cached(self._path, revision, payload)
        if self._revision != revision:
            super().deserialize(payload)
            self._revision = revision
        # SELECT callbacks cannot silently turn this path into a local-only
        # write. Restore the caller's previous query_only setting afterwards.
        query_only = super().execute("PRAGMA query_only").fetchone()[0]
        super().execute("PRAGMA query_only=ON")
        try:
            result = operation()
        finally:
            super().execute("PRAGMA query_only=" + ("ON" if query_only or self._readonly else "OFF"))
        # Retain legacy discovery/recovery behavior if a local reference was
        # removed. This is optional cache I/O, after returning the remote lease.
        if not self._cache_path.exists():
            try:
                materialize_database(self._cache_path, self._path, revision, digest, payload)
            except Exception:
                LOGGER.warning("Verified PostgreSQL read succeeded; local discovery cache could not be refreshed")
        return result

    def _operation(self, operation, *, read_only=False, connection_local=False):
        with self._mutex:
            if self._closed:
                raise sqlite3.ProgrammingError("Cannot operate on a closed database")
            if connection_local:
                # Foreign-key enforcement is SQLite connection state, not image
                # data. Applying it needs no PG lease or image serialization.
                return operation()
            if read_only and self._postgres is None and not self.in_transaction:
                result = self._read_operation(operation)
                if result is not _MISSING_IMAGE:
                    return result
            self._acquire()
            try:
                result = operation()
            except BaseException:
                if not self.in_transaction:
                    self._release(commit=False)
                raise
            if not self.in_transaction:
                self._release(commit=True)
            return result

    def cursor(self, factory=Cursor):
        if not isinstance(factory, type) or not issubclass(factory, Cursor):
            raise sqlite3.NotSupportedError("Managed databases require the PostgreSQL-aware cursor")
        return super().cursor(factory)

    def __del__(self):
        # sqlite3 normally rolls back an abandoned connection. Its remote
        # lease must be returned too, even when GC runs on another thread.
        db = getattr(self, "_postgres", None)
        if db is not None:
            self._postgres = None
            try:
                db.rollback()
            except Exception:
                pass
            try:
                self._lease_pool.putconn(db)
            except Exception:
                db.close()
            finally:
                guard = getattr(self, "_local_guard", None)
                self._local_guard = None
                if guard is not None:
                    guard.release()

    def execute(self, sql, parameters=()):
        return self.cursor().execute(sql, parameters)

    def executemany(self, sql, parameters):
        return self.cursor().executemany(sql, parameters)

    def executescript(self, script):
        return self.cursor().executescript(script)

    def commit(self):
        with self._mutex:
            super().commit()
            self._release(commit=True)

    def rollback(self):
        with self._mutex:
            super().rollback()
            self._release(commit=False)

    def close(self):
        with self._mutex:
            if self._closed:
                return
            try:
                super().rollback()
                self._release(commit=False)
            finally:
                self._closed = True
                self._original_image = None
                super().close()

    def backup(self, target, *, pages=-1, progress=None, name="main", sleep=0.250):
        return self._operation(lambda: super(Connection, self).backup(target, pages=pages, progress=progress, name=name, sleep=sleep))

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        if exc_type is None:
            self.commit()
        else:
            self.rollback()
        return False


def connect(database, timeout=5.0, detect_types=0, isolation_level="", check_same_thread=True, factory=None, cached_statements=128, uri=False, **kwargs):
    managed = managed_path(database, uri=uri)
    if managed is None:
        options = dict(timeout=timeout, detect_types=detect_types, isolation_level=isolation_level,
                       check_same_thread=check_same_thread, cached_statements=cached_statements, uri=uri, **kwargs)
        if factory is not None:
            options["factory"] = factory
        return native_connect(database, **options)
    if factory not in (None, sqlite3.Connection):
        raise sqlite3.NotSupportedError("Custom connection factory is unsupported for managed PostgreSQL databases")
    readonly = uri and parse_qs(urlsplit(os.fsdecode(database)).query).get("mode") == ["ro"]
    return Connection(*managed, timeout=timeout, detect_types=detect_types, isolation_level=isolation_level,
                      check_same_thread=check_same_thread, cached_statements=cached_statements, readonly=readonly, **kwargs)


def install_if_enabled():
    global _installed
    if _installed:
        return True
    marker = Path(os.environ.get("DATA_DIR", "/data")) / ".cloudtix-postgres-active.json"
    if not store.configured():
        if marker.exists():
            raise RuntimeError("PostgreSQL was activated; refusing a local SQLite fallback without Aiven configuration")
        return False
    from psycopg.errors import QueryCanceled, LockNotAvailable
    # Readiness is mandatory; cache warming is optional. A slow warm-up must
    # not restart the entire service or enable an unverified local fallback.
    with store.transaction() as db:
        if not store.ready(db):
            raise RuntimeError("Automatic PostgreSQL import must finish before starting bot workers")
    try:
        with store.transaction() as db:
            # MVCC keeps metadata/pages at one committed revision without
            # blocking the previous deployment's writers during a rollout.
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            all_metadata = db.execute("SELECT path,sha256,size,revision FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY size,path", (store.scope(),)).fetchall()
            metadata = []
            warm_bytes = 0
            for row in all_metadata:
                if warm_bytes + row[2] <= _MAX_CACHE:
                    metadata.append(row)
                    warm_bytes += row[2]
            revisions = {row[0]: row[3] for row in metadata}
            images = store.read_images(db, metadata)
        for path, payload in images.items():
            _cached(path, revisions[path], payload)
    except (QueryCanceled, LockNotAvailable):
        LOGGER.warning("PostgreSQL cache warm-up timed out; databases will be verified individually on first access")
    sqlite3.connect = connect
    _installed = True
    return True
