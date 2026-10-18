"""Process failures must not freeze the live Discord loop or its deadline."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from utils import self_test_process as process
from utils.system_self_test import CHILD


class ProcessTests(unittest.IsolatedAsyncioTestCase):
    async def test_failed_native_start_reports_phase_and_next_test_still_runs(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root/'test_fixture.py'
            path.write_text('assert True\n')
            with patch.object(process,'spawn',side_effect=OSError('test-only native start failure')):
                result = await process.isolated_process(root,path,CHILD,timeout=2)
            self.assertEqual(result['status'],'fail')
            self.assertEqual(result['phase'],'spawn')
            self.assertEqual(result['error'],'OSError')
            self.assertEqual((await process.isolated_process(root,path,CHILD,timeout=2))['status'],'pass')

    async def test_stalled_native_start_has_independent_deadline_and_late_child_is_killed(self):
        entered,release = threading.Event(),threading.Event()
        original = process.spawn
        pids = []
        def stalled(*args):
            entered.set()
            release.wait(5)
            pid = original(*args)
            pids.append(pid)
            return pid
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root/'test_fixture.py'
            path.write_text('import time\ntime.sleep(30)\n')
            try:
                with patch.object(process,'spawn',side_effect=stalled):
                    job = asyncio.create_task(process.isolated_process(root,path,CHILD,timeout=.15))
                    ticks = []
                    while not job.done():
                        ticks.append(time.monotonic())
                        await asyncio.sleep(.01)
                    result = await job
                    self.assertTrue(entered.is_set())
                    self.assertFalse(release.is_set())
                    self.assertEqual(result['status'],'timeout')
                    self.assertEqual(result['phase'],'spawn')
                    self.assertLess(result['seconds'],2)
                    self.assertLess(max(b-a for a,b in zip(ticks,ticks[1:])),.2)
            finally:
                release.set()
            path.write_text('assert True\n')
            next_result = await process.isolated_process(root,path,CHILD,timeout=3)
            self.assertEqual(next_result['status'],'pass',next_result)
            self.assertTrue(pids)
            with self.assertRaises(ProcessLookupError):
                os.kill(pids[0],0)

    async def test_stalled_process_wait_does_not_block_loop_or_cancellation(self):
        entered,release = threading.Event(),threading.Event()
        original = process.TestProcess.wait
        def stalled(job):
            job.phase = 'execution'
            entered.set()
            release.wait(5)
            return original(job)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root/'test_fixture.py'
            path.write_text('import time\ntime.sleep(30)\n')
            try:
                with patch.object(process.TestProcess,'wait',stalled):
                    task = asyncio.create_task(process.isolated_process(root,path,CHILD,timeout=.2))
                    result = await asyncio.wait_for(task,2)
                    self.assertTrue(entered.is_set())
                    self.assertFalse(release.is_set())
                    self.assertEqual(result['status'],'timeout')
            finally:
                release.set()
            self.assertEqual((await process.isolated_process(root,path,CHILD,timeout=.4))['status'],'timeout')

    async def test_blocked_application_executor_does_not_queue_diagnostic_work(self):
        release = threading.Event()
        executor = ThreadPoolExecutor(max_workers=1)
        asyncio.get_running_loop().set_default_executor(executor)
        blocked = executor.submit(release.wait,5)
        try:
            self.assertEqual(await process.bounded_work(lambda:42,timeout=.5),42)
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                path = root/'test_fixture.py'
                path.write_text('assert True\n')
                result = await process.isolated_process(root,path,CHILD,timeout=2)
                self.assertEqual(result['status'],'pass',result)
                self.assertFalse(release.is_set())
        finally:
            release.set()
            blocked.result(timeout=1)
            executor.shutdown(wait=True)

    async def test_native_child_watchdog_ends_an_idle_deadlock_and_keeps_trace(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root/'test_fixture.py'
            path.write_text('import threading\nlock=threading.Lock()\nlock.acquire()\nlock.acquire()\n')
            result = await process.isolated_process(root,path,CHILD,timeout=1)
            self.assertEqual(result['status'],'timeout',result)
            self.assertIn('Timeout (',result['output_tail'])

    async def test_timeout_terminates_grandchildren_in_a_separate_session(self):
        import psutil
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            marker = root/'grandchild.pid'
            path = root/'test_fixture.py'
            path.write_text('import subprocess,sys,time\nfrom pathlib import Path\n'
                'child=subprocess.Popen([sys.executable,"-c","import time; time.sleep(30)"],start_new_session=True)\n'
                f'Path({str(marker)!r}).write_text(str(child.pid))\ntime.sleep(30)\n')
            result = await process.isolated_process(root,path,CHILD,timeout=1)
            self.assertEqual(result['status'],'timeout')
            pid = int(marker.read_text())
            # SIGKILL is delivered by the kernel asynchronously, including
            # to children reparented when the leader's watchdog exits.
            deadline = time.monotonic()+.5
            while psutil.pid_exists(pid) and psutil.Process(pid).status() != psutil.STATUS_ZOMBIE and time.monotonic()<deadline:
                await asyncio.sleep(.01)
            if psutil.pid_exists(pid):
                self.assertEqual(psutil.Process(pid).status(),psutil.STATUS_ZOMBIE)

    async def test_memory_limit_reports_warning_then_next_test_can_run(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root/'test_fixture.py'
            path.write_text('import time\nvalue=bytearray(80*1024*1024)\ntime.sleep(30)\n')
            result = await process.isolated_process(root,path,CHILD,timeout=3,memory_limit=32*1024*1024)
            self.assertEqual(result['status'],'warning',result)
            self.assertEqual(result['reason'],'memory_limit')
            path.write_text('assert True\n')
            self.assertEqual((await process.isolated_process(root,path,CHILD,timeout=2))['status'],'pass')

    async def test_inheritable_application_descriptor_is_not_given_to_child(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            secret_path = root/'private-runtime-test-key'
            secret_path.write_text('test-only-placeholder')
            with secret_path.open() as secret:
                os.set_inheritable(secret.fileno(),True)
                path = root/'test_fixture.py'
                path.write_text('import os\n'
                    f'fd={secret.fileno()}\n'
                    'try: inherited=os.readlink(f"/proc/self/fd/{fd}")\n'
                    'except OSError: inherited=None\n'
                    f'assert inherited != {str(secret_path)!r}\n')
                result = await process.isolated_process(root,path,CHILD,timeout=2)
                self.assertEqual(result['status'],'pass',result)


if __name__ == '__main__':
    unittest.main()
