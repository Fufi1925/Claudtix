"""Short-lived API limits and one-use assertions in PostgreSQL.

Enable on every API process for a storage scope together. A rollback to the
SQLite registers requires a full minute offline so neither format contains
still-valid requests that the other format has not seen.
"""
import os
import sqlite3
import threading
import time
from contextlib import closing, contextmanager

from database import runtime, store
from database.resilience import StorageUnavailable, unavailable

ASSERTIONS = "db/security_actions.db"
LIMITS = "db/security_limits.db"
_initialized_scope = None
_initialize_lock = threading.Lock()

_RATE_FUNCTION = """
CREATE OR REPLACE FUNCTION public.cloudtix_take_api_limit(
    storage_scope text, current_window bigint, ip_key text, ip_cap integer,
    action_key text, action_cap integer, bucket_cap integer
) RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public AS $function$
DECLARE
    active_count bigint;
    ip_hits integer;
    action_hits integer;
BEGIN
    -- Hold the lock entirely inside PostgreSQL, including both increments.
    PERFORM pg_advisory_xact_lock(hashtextextended('cloudtix-api-limit:' || storage_scope, 0));
    DELETE FROM public.cloudtix_api_limits
        WHERE scope=storage_scope AND bucket_window<current_window;
    SELECT COUNT(*), MAX(hits) FILTER (WHERE bucket_key=ip_key),
        MAX(hits) FILTER (WHERE bucket_key=action_key)
        INTO active_count, ip_hits, action_hits
        FROM public.cloudtix_api_limits WHERE scope=storage_scope;
    IF active_count + (ip_hits IS NULL)::integer + (action_hits IS NULL)::integer > bucket_cap
        OR COALESCE(ip_hits, 0) >= ip_cap OR COALESCE(action_hits, 0) >= action_cap THEN
        RETURN false;
    END IF;
    INSERT INTO public.cloudtix_api_limits AS buckets (scope, bucket_key, bucket_window, hits)
        VALUES (storage_scope, ip_key, current_window, 1), (storage_scope, action_key, current_window, 1)
        ON CONFLICT (scope, bucket_key) DO UPDATE SET hits=buckets.hits+1;
    RETURN true;
END
$function$
"""


def enabled():
    return os.getenv("CLOUDTIX_NATIVE_API_SECURITY") == "1" and runtime.enabled()


def _legacy_rows(db, scope, path, table, sql, bound):
    managed = runtime.managed_path(path)
    if not managed or managed[0] != path:
        raise RuntimeError("API security storage path does not match the active scope")
    image = db.execute(
        "SELECT sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=%s", (scope, path)
    ).fetchone()
    if image is None:
        registered = db.execute(
            "SELECT 1 FROM public.cloudtix_sqlite_catalog WHERE scope=%s AND path=%s", (scope, path)
        ).fetchone()
        if registered:
            raise sqlite3.DatabaseError("Registered API security image is missing")
        return []
    with closing(runtime.native_connect(":memory:")) as source:
        source.deserialize(store.read_image(db, path, expected=image))
        if source.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
            return source.execute(sql, (bound,)).fetchall()
        return []


def prepare():
    """Carry forward active entries exactly once, in an atomic installation."""
    global _initialized_scope
    if not enabled():
        return
    scope = store.scope()
    if scope == _initialized_scope:
        return
    with _initialize_lock:
        if scope == _initialized_scope:
            return
        with store.transaction() as db:
            with db.pipeline():
                store.live_access_gate(db)
                db.execute("SELECT pg_advisory_xact_lock(730196298)")
                db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_api_security_scopes (
                    scope text PRIMARY KEY)""")
                db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_api_assertions (
                    scope text NOT NULL, assertion_id text NOT NULL, expires double precision NOT NULL,
                    PRIMARY KEY (scope, assertion_id))""")
                db.execute("""CREATE INDEX IF NOT EXISTS cloudtix_api_assertions_expiry
                    ON public.cloudtix_api_assertions (scope, expires)""")
                db.execute("""CREATE TABLE IF NOT EXISTS public.cloudtix_api_limits (
                    scope text NOT NULL, bucket_key text NOT NULL, bucket_window bigint NOT NULL,
                    hits integer NOT NULL, PRIMARY KEY (scope, bucket_key))""")
            if not store.ready(db):
                raise sqlite3.OperationalError("PostgreSQL import is incomplete")
            initialized = db.execute(
                "SELECT 1 FROM public.cloudtix_api_security_scopes WHERE scope=%s", (scope,)
            ).fetchone()
            if not initialized:
                with db.pipeline():
                    store.database_lock(db, ASSERTIONS)
                    store.database_lock(db, LIMITS)
                    db.execute(_RATE_FUNCTION)
                now = time.time()
                assertions = _legacy_rows(db, scope, ASSERTIONS, "used_assertions",
                    "SELECT jti,expires FROM used_assertions WHERE expires>=?", now - 10)
                buckets = _legacy_rows(db, scope, LIMITS, "rate_buckets",
                    "SELECT k,window,count FROM rate_buckets WHERE window>=?", int(now // 60))
                with db.cursor() as cursor:
                    if assertions:
                        cursor.executemany("INSERT INTO public.cloudtix_api_assertions VALUES (%s,%s,%s)",
                            [(scope, *row) for row in assertions])
                    if buckets:
                        cursor.executemany("INSERT INTO public.cloudtix_api_limits VALUES (%s,%s,%s,%s)",
                            [(scope, *row) for row in buckets])
                db.execute("INSERT INTO public.cloudtix_api_security_scopes VALUES (%s)", (scope,))
        _initialized_scope = scope


@contextmanager
def _connection():
    try:
        prepare()
        with store.api_security_pool().connection() as db:
            yield db
    except Exception as error:
        if unavailable(error):
            raise StorageUnavailable() from None
        raise


def consume(assertion_id, expires, now):
    with _connection() as db:
        return db.execute("""WITH pruned AS (
            DELETE FROM public.cloudtix_api_assertions WHERE scope=%s AND expires<%s
        )
        INSERT INTO public.cloudtix_api_assertions (scope, assertion_id, expires)
            SELECT %s,%s,%s WHERE %s>=EXTRACT(epoch FROM clock_timestamp())
            ON CONFLICT (scope, assertion_id) DO NOTHING RETURNING 1""",
            (store.scope(), now - 10, store.scope(), assertion_id, expires, expires)
        ).fetchone() is not None


def take(window, keys, bucket_cap):
    (ip_key, ip_cap), (action_key, action_cap) = keys
    with _connection() as db:
        return db.execute("SELECT public.cloudtix_take_api_limit(%s,%s,%s,%s,%s,%s,%s)",
            (store.scope(), window, ip_key, ip_cap, action_key, action_cap, bucket_cap)
        ).fetchone()[0]


def reserve_probes(window, keys, bucket_cap):
    """Charge up to four health reads in one commit, including the shared IP cap."""
    (ip_key, ip_cap), (action_key, action_cap) = keys
    with _connection() as db:
        return db.execute("""
            SELECT count(*) FILTER (WHERE public.cloudtix_take_api_limit(
                %s,%s,%s,%s,%s,%s,%s))
            FROM generate_series(1,4)
        """, (store.scope(), window, ip_key, ip_cap, action_key, action_cap, bucket_cap)).fetchone()[0]
