"""Provider interruption, bounded recovery and no ambiguous write replay."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import psycopg
from psycopg_pool import ConnectionPool, PoolClosed, PoolTimeout, TooManyRequests
from database import resilience as recovery


class DummyConnection:
    closed = False
    broken = False
    autocommit = False
    pgconn = SimpleNamespace(socket=42)

    def __enter__(self):return self
    def __exit__(self,*args):return False
    def close(self):self.closed = True


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.now = 0
        self.gate = recovery.OutageGate(clock=lambda:self.now)
        self.context = patch.object(recovery, 'GATE', self.gate);self.context.start();self.addCleanup(self.context.stop)

    def test_one_probe_across_pools_and_late_failures_cannot_undo_recovery(self):
        first = self.gate.enter();self.gate.failed(first)
        with self.assertRaises(recovery.StorageUnavailable):self.gate.enter()
        self.now = 2
        def enter(_):
            try:return self.gate.enter()
            except recovery.StorageUnavailable:return None
        with ThreadPoolExecutor(max_workers=16) as executor:permits=list(executor.map(enter,range(80)))
        active=[value for value in permits if value]
        self.assertEqual(len(active),1);self.assertTrue(active[0].probe)
        self.gate.succeeded(active[0]);self.gate.failed(first)
        self.assertTrue(self.gate.healthy)
        self.assertFalse(self.gate.enter().probe)

    def test_repeated_probe_failures_back_off_without_a_write_fallback(self):
        self.gate.failed(self.gate.enter())
        delays=[]
        for _ in range(9):
            self.now=self.gate.retry_at
            permit=self.gate.enter();self.gate.failed(permit)
            delays.append(self.gate.retry_at-self.now)
        self.assertEqual(delays,[2,4,8,16,30,30,30,30,30])
        with self.assertRaises(recovery.StorageUnavailable):self.gate.enter()

    def pool(self):
        pool=recovery.RecoveryPool('',min_size=0,max_size=1,timeout=5,open=False)
        self.addCleanup(pool.close);return pool

    def test_ordinary_pool_congestion_does_not_trip_the_outage_gate(self):
        pool=self.pool()
        with patch.object(ConnectionPool,'getconn',side_effect=PoolTimeout('synthetic busy')):
            with self.assertRaises(PoolTimeout):pool.getconn(timeout=.01)
        self.assertTrue(self.gate.healthy)

    def test_full_probe_pool_leaves_recovery_available_to_other_pools(self):
        self.gate.failed(self.gate.enter())
        self.now = self.gate.retry_at
        deadline = self.gate.retry_at
        with patch.object(ConnectionPool, 'getconn', side_effect=PoolTimeout('synthetic busy')):
            with self.assertRaises(PoolTimeout):
                self.pool().getconn()
        self.assertEqual(self.gate.retry_at, deadline)
        db = DummyConnection()
        with patch.object(ConnectionPool, 'getconn', return_value=db), patch.object(ConnectionPool, 'check_connection'):
            self.assertIs(self.pool().getconn(), db)
        self.assertTrue(self.gate.healthy)

    def test_connection_limit_preserves_existing_leases(self):
        for error in (psycopg.errors.TooManyConnections(), psycopg.OperationalError('FATAL: too many clients already')):
            with patch.object(psycopg.Connection, 'connect', side_effect=error):
                with self.assertRaises(psycopg.OperationalError):
                    recovery.RecoveryConnection.connect('')
            self.assertTrue(self.gate.healthy)
            self.assertTrue(recovery.unavailable(error))

    def test_deliberate_close_does_not_report_provider_disconnect(self):
        pool = self.pool()
        db = DummyConnection()
        with patch.object(ConnectionPool, 'getconn', return_value=db), patch.object(ConnectionPool, 'putconn'):
            pool.getconn().close()
            pool.putconn(db)
        self.assertTrue(self.gate.healthy)

    def test_only_full_queue_without_connections_is_marked_for_replacement(self):
        for size in (1, 0):
            pool = self.pool()
            with (
                patch.object(ConnectionPool, 'getconn', side_effect=TooManyRequests('synthetic full')),
                patch.object(pool, 'get_stats', return_value={'pool_size': size}),
            ):
                with self.assertRaises(TooManyRequests):
                    pool.getconn()
            self.assertEqual(pool.abandoned_wait_queue, size == 0)
            self.assertTrue(self.gate.healthy)

    def test_retiring_pool_keeps_other_pools_reachable(self):
        with patch.object(ConnectionPool, 'getconn', side_effect=PoolClosed('synthetic retirement')):
            with self.assertRaises(PoolClosed):
                self.pool().getconn()
        self.assertTrue(self.gate.healthy)
        self.assertTrue(recovery.unavailable(PoolClosed()))

    def test_store_replaces_abandoned_pool_before_next_checkout(self):
        from database import store
        old = Mock(abandoned_wait_queue=True)
        replacement = Mock(abandoned_wait_queue=False)
        with (
            tempfile.TemporaryDirectory() as private,
            patch.object(store, '_routing_pool', old),
            patch.object(store, '_certificate_directory', SimpleNamespace(name=private)),
            patch.object(store.Settings, 'from_environment',
                         return_value=store.Settings('postgresql://test.invalid/main', 'fixture')),
            patch.object(recovery, 'RecoveryPool', return_value=replacement) as factory,
        ):
            self.assertIs(store.routing_pool(), replacement)
            self.assertIs(store.routing_pool(), replacement)
        old.close.assert_called_once_with(timeout=0)
        factory.assert_called_once()

    def test_background_connect_failure_opens_gate_even_when_driver_logging_is_disabled(self):
        with patch.object(psycopg.Connection, 'connect', side_effect=psycopg.OperationalError('synthetic disconnected provider')):
            with self.assertRaises(psycopg.OperationalError):
                recovery.RecoveryConnection.connect('')
        self.assertFalse(self.gate.healthy)
        initial_deadline = self.gate.retry_at
        self.now = .5
        for _ in range(20):
            self.gate.transport_failed()
        self.assertEqual(self.gate.retry_at, initial_deadline)
        self.now = initial_deadline
        self.assertTrue(self.gate.enter().probe)

    def test_closed_interface_errors_are_transient_but_invalid_cursor_is_a_bug(self):
        self.assertTrue(recovery.connection_failure(psycopg.InterfaceError('the connection is closed')))
        self.assertFalse(recovery.connection_failure(psycopg.InterfaceError('the cursor is closed')))

    def test_half_open_checkout_uses_one_bounded_real_probe_even_for_short_read_lease(self):
        self.gate.failed(self.gate.enter());self.now=2
        db=DummyConnection();pool=self.pool()
        with patch.object(ConnectionPool,'getconn',return_value=db) as checkout,patch.object(ConnectionPool,'check_connection') as check,patch.object(ConnectionPool,'putconn') as returned:
            self.assertIs(pool.getconn(timeout=.01),db)
            checkout.assert_called_once_with(timeout=5)
            check.assert_called_once_with(db)
            self.assertTrue(self.gate.healthy)
            pool.putconn(db);returned.assert_called_once_with(db)

    def test_mid_write_disconnect_is_returned_once_and_never_replayed(self):
        pool=self.pool();db=DummyConnection();writes=[]
        def write():
            writes.append('one application mutation')
            db.closed=True;db.broken=True
            raise psycopg.OperationalError('synthetic disconnect during commit; outcome unknown')
        with patch.object(ConnectionPool,'getconn',return_value=db),patch.object(ConnectionPool,'putconn') as returned:
            with self.assertRaises(psycopg.OperationalError):
                with pool.connection():write()
            returned.assert_called_once_with(db)
            with self.assertRaises(recovery.StorageUnavailable):pool.getconn()
        self.assertEqual(len(writes),1)
        self.assertFalse(self.gate.healthy)

    def test_idle_check_has_no_healthy_network_roundtrip_and_detects_closed_socket(self):
        db=DummyConnection()
        with patch.object(recovery.select,'select',return_value=([],[],[])),patch.object(ConnectionPool,'check_connection') as checked:
            recovery.check_connection(db);checked.assert_not_called()
        with patch.object(recovery.select,'select',return_value=([42],[],[])),patch.object(ConnectionPool,'check_connection') as checked:
            recovery.check_connection(db);checked.assert_called_once_with(db)
        db.closed=True
        with self.assertRaises(psycopg.OperationalError):recovery.check_connection(db)
        self.assertTrue(self.gate.healthy)
        db.closed = False
        with patch.object(recovery.select, 'select', return_value=([42], [], [])), \
             patch.object(ConnectionPool, 'check_connection', side_effect=psycopg.OperationalError('synthetic idle EOF')):
            with self.assertRaises(psycopg.OperationalError):
                recovery.check_connection(db)
        self.assertTrue(self.gate.healthy)

    def test_database_unavailability_has_safe_503_classification_but_programming_errors_do_not(self):
        from api.storage_errors import is_busy,busy_response
        for error in (psycopg.OperationalError('PRIVATE_SYNTHETIC_DETAIL'),psycopg.errors.AdminShutdown(),psycopg.errors.LockNotAvailable(),recovery.StorageUnavailable()):
            self.assertTrue(is_busy(error))
        self.assertFalse(is_busy(psycopg.ProgrammingError('SQL bug')))
        self.assertFalse(is_busy(sqlite3.OperationalError('no such table: actual_bug')))
        response=busy_response()
        self.assertEqual(response.status_code,503)
        self.assertEqual(response.headers['cache-control'],'no-store')
        self.assertNotIn(b'PRIVATE',response.body)

    def test_known_transport_noise_is_redacted_and_bounded_unknown_errors_stay_visible(self):
        noise=recovery.DriverNoiseFilter()
        def message(text):return logging.LogRecord('psycopg.pool',logging.WARNING,'fixture',1,text,(),None)
        with patch.object(recovery.time,'monotonic',return_value=0):
            first=message('error connecting in pool-1: PRIVATE_SYNTHETIC_DETAIL')
            self.assertTrue(noise.filter(first));self.assertNotIn('PRIVATE',first.getMessage())
            for _ in range(100):self.assertFalse(noise.filter(message('error connecting in pool-3: another detail')))
        bug=message('unexpected database syntax error')
        self.assertTrue(noise.filter(bug));self.assertEqual(bug.getMessage(),'unexpected database syntax error')
        with patch.object(recovery.time,'monotonic',return_value=61):self.assertTrue(noise.filter(message('error connecting in pool-2: retry')))
        self.assertEqual(len(noise.after),1)


class StatsSchemaTests(unittest.IsolatedAsyncioTestCase):
    async def test_concurrent_counter_reads_migrate_once_and_preserve_schema_on_restart(self):
        cwd=Path.cwd()
        with tempfile.TemporaryDirectory() as directory,patch.dict(os.environ,{'PATH':os.defpath,'PYTHON_DOTENV_DISABLED':'1','DATA_DIR':directory},clear=True):
            os.chdir(directory)
            try:
                from utils import server_stats_store as stats
                from utils.schema_once import SchemaOnce
                with patch.object(stats,'DB_PATH',str(Path(directory)/'stats.db')),patch.object(stats,'_schema',SchemaOnce()),patch.object(stats,'_initialize_schema',wraps=stats._initialize_schema) as initialize:
                    await asyncio.gather(*(stats.get(index) for index in range(24)))
                    self.assertEqual(initialize.await_count,1)
                    await stats.save(123,{'humans_enabled':True})
                    self.assertTrue((await stats.get(123))['humans_enabled'])
                    self.assertEqual(initialize.await_count,1)
                    with patch.object(stats,'_schema',SchemaOnce()):
                        self.assertTrue((await stats.get(123))['humans_enabled'])
                    self.assertEqual(initialize.await_count,2)
            finally:os.chdir(cwd)


if __name__=='__main__':unittest.main()
