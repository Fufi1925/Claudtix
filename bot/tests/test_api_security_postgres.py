"""Integration tests using a scratch PostgreSQL server on a local socket."""
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from unittest.mock import patch
from uuid import uuid4

import psycopg
from psycopg_pool import ConnectionPool

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from database import api_security, runtime, store
from api import rate_limits


SOCKET_DIR = os.getenv("CLOUDTIX_TEST_POSTGRES_SOCKET", "")


@unittest.skipUnless(SOCKET_DIR.startswith("/tmp/") and Path(SOCKET_DIR).is_dir(),
                     "requires a scratch PostgreSQL instance on a local socket")
class ApiSecurityPostgres(unittest.TestCase):
    def setUp(self):
        self.settings = dict(host=SOCKET_DIR, user="ct_test", dbname="postgres")
        self.scope = uuid4().hex * 2
        self.root = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.dict(os.environ, {
            "CLOUDTIX_STORAGE_SCOPE": self.scope,
            "CLOUDTIX_NATIVE_API_SECURITY": "1",
            "DATA_DIR": self.root,
        }))
        self.enterContext(patch.object(runtime, "enabled", return_value=True))
        self.enterContext(patch.object(api_security, "_initialized_scope", None))
        self.enterContext(patch.object(runtime, "managed_path",
            side_effect=lambda path: (path, Path(self.root) / path)))
        self.general = self.enterContext(ConnectionPool(kwargs=self.settings, min_size=1, max_size=2, open=True))
        self.security = self.enterContext(ConnectionPool(kwargs={**self.settings, "autocommit": True},
            min_size=1, max_size=3, open=True))
        self.enterContext(patch.object(store, "pool", return_value=self.general))
        self.enterContext(patch.object(store, "api_security_pool", return_value=self.security))
        with psycopg.connect(**self.settings) as db:
            store.ensure_schema(db)
            db.execute("INSERT INTO public.cloudtix_storage_migrations (scope,version,manifest) VALUES (%s,1,'{}')",
                (self.scope,))

    def seed(self, path, sql, values):
        with closing(sqlite3.connect(":memory:")) as local:
            local.executescript(sql)
            local.execute("INSERT INTO " + ("used_assertions" if path == api_security.ASSERTIONS else "rate_buckets")
                + " VALUES (" + ",".join("?" for _ in values) + ")", values)
            payload = local.serialize()
        with psycopg.connect(**self.settings) as db:
            store.write_image(db, path, payload)

    def test_initialization_preserves_active_entries(self):
        from hashlib import sha256
        now = int(time.time())
        nonce = uuid4().hex
        self.seed(api_security.ASSERTIONS, "CREATE TABLE used_assertions (jti TEXT PRIMARY KEY, expires REAL)",
            (nonce, now + 30))
        self.seed(api_security.LIMITS, "CREATE TABLE rate_buckets (k TEXT PRIMARY KEY, window INTEGER, count INTEGER)",
            (sha256(b"action:ip:user:GET:/dashboard").hexdigest(), now // 60, 4))
        api_security.prepare()
        self.assertFalse(api_security.consume(nonce, now + 30, now))
        self.assertEqual(rate_limits.take("ip", "user", "GET", "/dashboard", 5, now=now), 0)
        with patch.object(api_security, "_initialized_scope", None):
            api_security.prepare()
        self.assertGreater(rate_limits.take("ip", "user", "GET", "/dashboard", 5, now=now), 0)
        self.assertEqual(rate_limits.take("ip", "user", "GET", "/dashboard", 5, now=now + 60), 0)

    def test_concurrent_requests_have_one_use_and_exact_limits(self):
        api_security.prepare()
        now = int(time.time())
        nonce = uuid4().hex
        with ThreadPoolExecutor(max_workers=10) as requests:
            repeats = list(requests.map(lambda _: api_security.consume(nonce, now + 30, now), range(30)))
            rates = list(requests.map(lambda _: rate_limits.take("ip", "user", "GET", "/page", 5, now=now),
                range(40)))
        self.assertEqual(repeats.count(True), 1)
        self.assertEqual(rates.count(0), 5)
        self.assertFalse(api_security.consume(uuid4().hex, now - 1, now))
        with patch.object(rate_limits, "MAX_BUCKETS", 2):
            self.assertGreater(rate_limits.take("ip", "user", "GET", "/other", 5, now=now), 0)
            self.assertEqual(rate_limits.take("other", "user", "GET", "/other", 5, now=now + 60), 0)

    def test_autocommit_reads_check_current_revision_and_match_cold_pages(self):
        path = "db/example.db"
        with closing(sqlite3.connect(":memory:")) as local, psycopg.connect(**self.settings) as remote:
            local.execute("CREATE TABLE example (number integer)")
            local.execute("INSERT INTO example VALUES (1)")
            local.commit()
            first = local.serialize()
            revision = store.write_image(remote, path, first)
            remote.commit()
            self.enterContext(patch.object(store, "configured", return_value=True))
            self.enterContext(patch.object(store, "snapshot_pool", return_value=self.general))
            self.enterContext(patch.object(store, "routing_pool", return_value=self.security))
            self.enterContext(patch.object(runtime, "_installed", True))
            self.addCleanup(runtime.release_image_cache)
            self.addCleanup(store.clear_routing_cache)
            runtime._cached(path, revision, first)
            self.assertEqual(store.routing_image(path), first)
            local.execute("UPDATE example SET number=2")
            local.commit()
            second = local.serialize()
            store.write_image(remote, path, second, previous=first)
            remote.commit()
            with runtime.read_snapshots([path]) as snapshots:
                self.assertEqual(snapshots[path].execute("SELECT number FROM example").fetchone()[0], 2)
                with self.assertRaises(sqlite3.OperationalError):
                    snapshots[path].execute("DELETE FROM example")
            self.assertEqual(store.routing_image(path), second)
            with patch.object(store, "read_connection", side_effect=AssertionError("cached read opened a transaction")):
                with runtime.read_snapshots([path]) as snapshots:
                    self.assertEqual(snapshots[path].execute("SELECT number FROM example").fetchone()[0], 2)
            self.assertTrue(store.probe())
            with self.general.connection() as reader:
                self.assertFalse(reader.autocommit)

    def test_missing_registered_image_fails_closed_and_can_recover(self):
        with psycopg.connect(**self.settings) as db:
            db.execute("INSERT INTO public.cloudtix_sqlite_catalog VALUES (%s,%s)",
                (self.scope, api_security.ASSERTIONS))
        with self.assertRaisesRegex(sqlite3.DatabaseError, "Registered API security image"):
            api_security.prepare()
        with psycopg.connect(**self.settings) as db:
            if db.execute("SELECT to_regclass('public.cloudtix_api_security_scopes')").fetchone()[0]:
                self.assertIsNone(db.execute(
                    "SELECT 1 FROM public.cloudtix_api_security_scopes WHERE scope=%s", (self.scope,)
                ).fetchone())
        now = int(time.time())
        nonce = uuid4().hex
        self.seed(api_security.ASSERTIONS, "CREATE TABLE used_assertions (jti TEXT PRIMARY KEY, expires REAL)",
            (nonce, now + 30))
        api_security.prepare()
        self.assertFalse(api_security.consume(nonce, now + 30, now))

    def test_health_reservations_debit_both_buckets_and_expire(self):
        now = int(time.time())
        def check(ip='ip', at=now, limit=5):
            return rate_limits.take(ip, '', 'GET', '/api/v1/health', limit, now=at)
        with patch.object(api_security, 'reserve_probes', wraps=api_security.reserve_probes) as reserve:
            self.assertEqual(check(), 0)
            with psycopg.connect(**self.settings) as db:
                rows = db.execute("SELECT hits FROM public.cloudtix_api_limits WHERE scope=%s", (self.scope,)).fetchall()
                self.assertEqual(rows, [(4,), (4,)])
            self.assertEqual([check() for _ in range(3)], [0]*3)
            self.assertEqual(reserve.call_count, 1)
            self.assertEqual(check(), 0)
            self.assertGreater(check(), 0)
            self.assertEqual(check('other'), 0)
            self.assertGreater(check('other', limit=1), 0)
            self.assertEqual(check(at=now+60), 0)
            self.assertEqual(reserve.call_count, 6)

    def test_parallel_health_checks_cannot_exceed_budget(self):
        now = int(time.time())
        def check(_):
            return rate_limits.take('ip', '', 'GET', '/api/v1/health', 7, now=now)
        with ThreadPoolExecutor(max_workers=10) as pool:
            result = list(pool.map(check, range(40)))
        self.assertEqual(result.count(0), 7)
