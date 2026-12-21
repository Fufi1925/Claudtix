"""Fresh read projections must never turn remote failures into local data."""
from contextlib import contextmanager, nullcontext
import hashlib
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from database import runtime
from utils.dashboard_reads import module_counts


class FirewallLeaseTests(unittest.TestCase):
    def test_security_lease_only_for_single_firewall_revision(self):
        path = 'db/firewall.db'
        payload = b'current'
        digest = hashlib.sha256(payload).hexdigest()
        pool = Mock()
        pool.connection.return_value = nullcontext('security')
        with patch.object(runtime.store, 'configured', return_value=True), \
             patch.object(runtime.store, 'scope', return_value='test'), \
             patch.object(runtime, '_cache', {('test', path, 1): payload}), \
             patch.object(runtime, '_cached', return_value=payload), \
             patch.object(runtime.store, 'api_security_pool', return_value=pool), \
             patch.object(runtime.store, 'image_metadata', return_value=[(path,1,1,digest,len(payload))]) as read:
            self.assertEqual(runtime._warm_images([path], 'test')[path][2], payload)
            read.assert_called_once_with('security', 'test', [path])
            self.assertIsNone(runtime._warm_images([path, 'db/other.db'], 'test'))
            pool.connection.assert_called_once()


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.images = {}
        self.catalog = set()
        self.opened = self.closed = 0
        for index in range(4):
            with runtime.native_connect(':memory:') as db:
                db.execute('CREATE TABLE feature(guild_id INTEGER,enabled INTEGER)')
                db.execute('INSERT INTO feature VALUES(7,1)')
                db.commit()
                self.images[f'db/{index}.db'] = db.serialize()
        def execute(sql, args=()):
            if 'SELECT version' in sql:
                return SimpleNamespace(fetchone=lambda: (1,))
            if 'SELECT path,revision' in sql:
                return SimpleNamespace(fetchall=lambda: [(name, 1, hashlib.sha256(payload).hexdigest(), len(payload))
                    for name, payload in self.images.items() if name in args[1]])
            if 'SELECT 1' in sql:
                return SimpleNamespace(fetchone=lambda: (1,) if self.catalog.intersection(args[1]) else None)
            self.assertTrue(sql.startswith('SET TRANSACTION'))
        @contextmanager
        def read():
            self.opened += 1
            try:
                yield SimpleNamespace(execute=execute, pipeline=nullcontext)
            finally:
                self.closed += 1
        for change in [patch.object(runtime, '_installed', True),
                       patch.object(runtime, 'managed_path', lambda path: (path, Path(path))),
                       patch.object(runtime, '_cached', return_value=None),
                       patch.object(runtime.store, 'scope', return_value='synthetic'),
                       patch.object(runtime.store, 'read_connection', read),
                       patch.object(runtime.store, 'read_image', side_effect=lambda db, name, **kwargs: self.images[name])]:
            change.start()
            self.addCleanup(change.stop)

    def test_many_queries_share_one_verified_read_and_cannot_write(self):
        with runtime.read_snapshots(self.images) as databases:
            self.assertEqual(self.closed, 1)  # No remote lease during evaluation.
            for db in databases.values():
                for _ in range(10):
                    self.assertEqual(db.execute('SELECT COUNT(*) FROM feature').fetchone()[0], 1)
                with self.assertRaises(sqlite3.OperationalError):
                    db.execute('DELETE FROM feature')
        self.assertEqual((self.opened, self.closed), (1, 1))

    def test_next_request_reads_new_committed_data_without_ttl(self):
        with runtime.read_snapshots(['db/0.db']) as databases:
            self.assertEqual(databases['db/0.db'].execute('SELECT COUNT(*) FROM feature').fetchone()[0], 1)
        with runtime.native_connect(':memory:') as db:
            db.deserialize(self.images['db/0.db'])
            db.execute('INSERT INTO feature VALUES(7,1)')
            db.commit()
            self.images['db/0.db'] = db.serialize()
        with runtime.read_snapshots(['db/0.db']) as databases:
            self.assertEqual(databases['db/0.db'].execute('SELECT COUNT(*) FROM feature').fetchone()[0], 2)
        self.assertEqual(self.opened, 2)

    def test_missing_registered_image_and_corrupt_cache_fail_closed(self):
        self.catalog.add('db/missing.db')
        with self.assertRaises(sqlite3.DatabaseError):
            with runtime.read_snapshots(['db/missing.db']): pass
        with patch.object(runtime, '_cached', return_value=b'corrupt'):
            with self.assertRaises(sqlite3.DatabaseError):
                with runtime.read_snapshots(['db/0.db']): pass
        self.assertEqual(self.opened, self.closed)

    def test_read_failure_does_not_fall_back_to_disk(self):
        with patch.object(runtime.store, 'read_connection', side_effect=ConnectionError('offline')):
            with self.assertRaises(ConnectionError):
                with runtime.read_snapshots(['db/0.db']): pass

    def test_projection_keeps_guild_isolation_conditions_and_legacy_column_names(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(runtime, '_installed', False):
            name = str(Path(directory) / 'legacy.db')
            with runtime.native_connect(name) as db:
                db.execute('CREATE TABLE feature(server_id INTEGER, enabled INTEGER)')
                db.executemany('INSERT INTO feature VALUES(?,?)', [(7,1),(7,0),(8,1)])
            checks = [('key','Label',name,'feature','enabled=1','route')]
            self.assertEqual(module_counts(checks, 7), [1])
            with runtime.native_connect(name) as db:
                db.execute('UPDATE feature SET enabled=0 WHERE server_id=7')
            self.assertEqual(module_counts(checks, 7), [0])


if __name__ == '__main__': unittest.main()
