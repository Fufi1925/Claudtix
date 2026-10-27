"""Real aiosqlite burst, cancellation, nested transaction and cross-loop tests."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import aiosqlite
from database import async_workers as workers
workers.install()

class WorkersTests(unittest.IsolatedAsyncioTestCase):
    async def test_256_connection_burst_keeps_thread_count_bounded_and_data_intact(self):
        baseline=threading.active_count();maximum=baseline
        async def operation(number):
            nonlocal maximum
            async with aiosqlite.connect(':memory:') as db:
                await db.execute('CREATE TABLE retained(value INTEGER)')
                await db.execute('INSERT INTO retained VALUES(?)',(number,))
                await db.commit()
                async with aiosqlite.connect(':memory:') as nested:
                    maximum=max(maximum,threading.active_count())
                    async with nested.execute('SELECT 19') as cursor:
                        self.assertEqual((await cursor.fetchone())[0],19)
                await asyncio.sleep(.001)
                async with db.execute('SELECT value FROM retained') as cursor:
                    return (await cursor.fetchone())[0]
        values=await asyncio.wait_for(asyncio.gather(*(operation(n) for n in range(256))),30)
        self.assertEqual(values,list(range(256)))
        self.assertLessEqual(maximum,baseline+workers.admission.limit*2)
        self.assertFalse(workers.admission._owners)
        self.assertEqual(threading.active_count(),baseline)

    async def test_cancelled_waiter_does_not_take_or_leak_admission(self):
        admission=workers.Admission(1)
        owner=await admission.acquire()
        # This request is independent, rather than an awaited child query.
        from contextvars import Context
        waiter=asyncio.create_task(admission.acquire(),context=Context())
        await asyncio.sleep(.02);waiter.cancel()
        with self.assertRaises(asyncio.CancelledError):await waiter
        admission.release(owner)
        self.assertFalse(admission._owners);self.assertFalse(admission._queue)

    async def test_awaited_child_queries_do_not_deadlock_behind_their_parent(self):
        async def child():
            async with aiosqlite.connect(':memory:') as db:
                async with db.execute('SELECT 23') as cursor:return (await cursor.fetchone())[0]
        async def parent():
            async with aiosqlite.connect(':memory:'):
                return await asyncio.gather(child(),child())
        result=await asyncio.wait_for(asyncio.gather(*(parent() for _ in range(16))),5)
        self.assertEqual(result,[[23,23]]*16)
        self.assertFalse(workers.admission._owners)

    async def test_cancelled_connect_terminates_worker_before_releasing_slot(self):
        import sqlite3
        original=sqlite3.connect;baseline=threading.active_count()
        def connect(*args,**kwargs):time.sleep(.05);return original(*args,**kwargs)
        async def operation():
            async with aiosqlite.connect(':memory:'):pass
        with patch.object(sqlite3,'connect',connect):
            task=asyncio.create_task(operation());await asyncio.sleep(.01);task.cancel()
            with self.assertRaises(asyncio.CancelledError):await asyncio.wait_for(task,2)
        self.assertFalse(workers.admission._owners)
        self.assertEqual(threading.active_count(),baseline)

    async def test_repeated_cancellation_waits_for_close_and_preserves_rollback(self):
        with tempfile.TemporaryDirectory() as folder:
            path=str(Path(folder)/'retained.db')
            async with aiosqlite.connect(path) as db:
                await db.execute('CREATE TABLE values_(value INTEGER)');await db.commit()
            entered=asyncio.Event();closing=asyncio.Event();allow_close=asyncio.Event()
            original=workers._finish_close
            async def delayed(connection,close):
                closing.set();await allow_close.wait();await original(connection,close)
            async def operation():
                async with aiosqlite.connect(path) as db:
                    await db.execute('INSERT INTO values_ VALUES(1)')
                    entered.set();await asyncio.Event().wait()
            with patch.object(workers,'_finish_close',delayed):
                task=asyncio.create_task(operation());await entered.wait();task.cancel();await closing.wait()
                task.cancel();await asyncio.sleep(.01)
                self.assertTrue(workers.admission._owners)
                allow_close.set()
                with self.assertRaises(asyncio.CancelledError):await task
            async with aiosqlite.connect(path) as db:
                async with db.execute('SELECT count(*) FROM values_') as cursor:
                    self.assertEqual((await cursor.fetchone())[0],0)
            self.assertFalse(workers.admission._owners)

    async def test_failed_connect_releases_slot_and_persistent_connection_stays_supported(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaises(aiosqlite.OperationalError):
                async with aiosqlite.connect(str(Path(folder)/'absent'/'missing.db')):pass
        self.assertFalse(workers.admission._owners)
        connection=await aiosqlite.connect(':memory:')
        try:
            self.assertFalse(workers.admission._owners)
            await connection.execute('CREATE TABLE persistent(value INTEGER)')
        finally:await connection.close()

    async def test_two_event_loops_share_one_budget_without_lock_binding_errors(self):
        admission=workers.Admission(3);maximum=0
        async def operation():
            nonlocal maximum
            owner=await admission.acquire()
            try:
                maximum=max(maximum,len(admission._owners))
                await asyncio.sleep(.002)
            finally:admission.release(owner)
        def run():
            async def main():await asyncio.gather(*(operation() for _ in range(32)))
            asyncio.run(main())
        def threads():
            with ThreadPoolExecutor(max_workers=2) as pool:
                list(pool.map(lambda _:run(),range(2)))
        await asyncio.wait_for(asyncio.to_thread(threads),5)
        self.assertLessEqual(maximum,3);self.assertFalse(admission._owners)

if __name__=='__main__':unittest.main()
