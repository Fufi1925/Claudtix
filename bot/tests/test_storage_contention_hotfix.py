"""Regression coverage for DB contention and firewall snapshot isolation."""
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import time
import unittest
from contextlib import contextmanager
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["PYTHON_DOTENV_DISABLED"] = "1"


class FirewallContentionTests(unittest.TestCase):
    def test_firewall_evaluation_uses_read_snapshot_when_managed(self):
        from utils import firewall
        from database import runtime
        with tempfile.TemporaryDirectory() as directory:
            path = str(Path(directory) / "firewall.db")
            with patch.object(firewall, "DB_PATH", path), patch.object(runtime, "enabled", return_value=True):
                with sqlite3.connect(path) as db:
                    db.execute("CREATE TABLE firewall_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)")
                    db.execute("CREATE TABLE firewall_rules(id INTEGER PRIMARY KEY,kind TEXT,value TEXT,enabled INTEGER,expires_at INTEGER,priority INTEGER,created_at INTEGER)")
                    db.executemany("INSERT INTO firewall_settings VALUES(?,?)", firewall.DEFAULTS.items())
                @contextmanager
                def snapshot(paths):
                    self.assertEqual(paths, [path])
                    with sqlite3.connect(path) as db:
                        db.row_factory = sqlite3.Row
                        yield {path: db}
                with patch.object(runtime, "read_snapshots", side_effect=snapshot), \
                     patch.object(firewall, "ensure", return_value=None), \
                     patch.object(firewall, "_connect", side_effect=AssertionError("writer path used")):
                    result = firewall.evaluate("203.0.113.10", "GET", "/api/v1/test")
                self.assertTrue(result["allowed"])

    def test_retention_cleanup_does_not_hold_shared_lock_during_database_wait(self):
        from utils import firewall
        entered = threading.Event()
        release = threading.Event()
        failed = []

        @contextmanager
        def slow_connection():
            entered.set()
            if not release.wait(3):
                raise AssertionError("cleanup remained blocked")
            with sqlite3.connect(":memory:") as db:
                db.execute("CREATE TABLE firewall_events(created_at INTEGER)")
                db.execute("CREATE TABLE firewall_rules(expires_at INTEGER)")
                yield db

        with patch.object(firewall, "_schema_key", ("already",)), \
             patch.object(firewall, "_pruned_at", 0.0), \
             patch.object(firewall, "_pruning", False), \
             patch.object(firewall, "_connect", side_effect=slow_connection):
            with patch("os.path.realpath", return_value="already"), \
                 patch.object(firewall.sqlite3, "connect", firewall.sqlite3.connect):
                # Override the memoized schema key with the actual calculated value.
                firewall._schema_key = ("already", os.getenv("DATA_DIR", ""), firewall.sqlite3.connect)
                worker = threading.Thread(target=lambda: self._run_cleanup(firewall, failed), daemon=True)
                worker.start()
                try:
                    self.assertTrue(entered.wait(2))
                    acquired = firewall._lock.acquire(timeout=.5)
                    self.assertTrue(acquired, "cleanup held the global firewall lock")
                    if acquired:
                        firewall._lock.release()
                finally:
                    release.set()
                    worker.join(3)
                self.assertFalse(failed)

    @staticmethod
    def _run_cleanup(firewall, failures):
        try:
            firewall.ensure(force=False)
        except BaseException as error:
            failures.append(error)


class PoolFallbackTests(unittest.TestCase):
    def test_read_connection_falls_back_without_queueing_when_general_pool_is_busy(self):
        from database import store
        from psycopg_pool import TooManyRequests

        class FakePool:
            def __init__(self, failure=False):
                self.failure = failure
                self.returned = False
                self.checkouts = 0

            def get_stats(self):
                return {"pool_available": 0 if self.failure else 1}

            def getconn(self, timeout=None):
                self.checkouts += 1
                if self.failure:
                    raise TooManyRequests("queue full")
                return self

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def putconn(self, db):
                self.returned = True

            @contextmanager
            def connection(self):
                yield "reserved reader"

        general = FakePool(failure=True)
        reserved = FakePool()
        with patch.object(store, "pool", return_value=general), \
             patch.object(store, "_get_pool", return_value=reserved) as alternate:
            with store.read_connection() as db:
                self.assertEqual(db, "reserved reader")
        alternate.assert_called_once_with(routing=False, reading=True)
        self.assertEqual(general.checkouts, 0)


if __name__ == "__main__":
    unittest.main()
