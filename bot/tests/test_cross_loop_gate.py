import asyncio
from pathlib import Path
import sys
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.loop_bridge import CrossLoopGate


class CrossLoopGateTests(unittest.TestCase):
    def test_shared_limit_and_cancellation_across_two_event_loops(self):
        gate = CrossLoopGate(1)
        acquired = threading.Event()
        release = threading.Event()

        def hold():
            async def run():
                self.assertTrue(await gate.acquire())
                acquired.set()
                await asyncio.to_thread(release.wait)
                gate.release()
            asyncio.run(run())

        thread = threading.Thread(target=hold)
        thread.start()
        try:
            self.assertTrue(acquired.wait(2))

            async def check():
                self.assertFalse(await gate.acquire(timeout=0.05))
                waiter = asyncio.create_task(gate.acquire(timeout=2))
                await asyncio.sleep(0.03)
                waiter.cancel()
                with self.assertRaises(asyncio.CancelledError):
                    await waiter
                release.set()
                self.assertTrue(await gate.acquire(timeout=2))
                gate.release()

            asyncio.run(check())
        finally:
            release.set()
            thread.join(3)
        self.assertFalse(thread.is_alive())


if __name__ == '__main__':
    unittest.main()
