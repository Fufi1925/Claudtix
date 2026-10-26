"""Real async overlap, cancellation, retry and HTTP security decision checks."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import sys
import time
import types
import unittest
from unittest.mock import patch, Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'
# Avoid the unrelated legacy utils package side effects, like other API tests.
if 'utils' not in sys.modules:
    utils = types.ModuleType('utils'); utils.__path__ = [str(Path(__file__).resolve().parents[1] / 'utils')]; sys.modules['utils'] = utils
from api.read_flights import ReadFlights
from api.request_logging import RequestLogPolicy


class ReadFlightTests(unittest.IsolatedAsyncioTestCase):
    async def test_parallel_reads_share_work_but_later_read_is_fresh(self):
        flights = ReadFlights(); calls = 0; value = 0
        async def load():
            nonlocal calls
            calls += 1
            await asyncio.sleep(.02)
            return value
        self.assertEqual(await asyncio.gather(*(flights.run('a', load) for _ in range(40))), [0] * 40)
        self.assertEqual(calls, 1)
        value = 9
        self.assertEqual(await flights.run('a', load), 9)
        self.assertEqual(calls, 2)

    async def test_caller_cancellation_does_not_cancel_shared_work(self):
        flights = ReadFlights(); entered = asyncio.Event(); release = asyncio.Event()
        async def load():
            entered.set(); await release.wait(); return 7
        a = asyncio.create_task(flights.run('a', load)); await entered.wait()
        b = asyncio.create_task(flights.run('a', load)); await asyncio.sleep(0)
        a.cancel()
        with self.assertRaises(asyncio.CancelledError): await a
        release.set(); self.assertEqual(await b, 7)

    async def test_error_is_shared_and_a_later_request_retries(self):
        flights = ReadFlights(); calls = 0
        async def fail():
            nonlocal calls
            calls += 1; await asyncio.sleep(.01); raise RuntimeError('unavailable')
        result = await asyncio.gather(*(flights.run('a', fail) for _ in range(20)), return_exceptions=True)
        self.assertTrue(all(isinstance(error, RuntimeError) for error in result)); self.assertEqual(calls, 1)
        with self.assertRaises(RuntimeError): await flights.run('a', fail)
        self.assertEqual(calls, 2)

    async def test_users_and_event_loops_are_isolated(self):
        flights = ReadFlights()
        async def run(value):
            async def load(): await asyncio.sleep(.01); return value
            return await flights.run('same-key', load)
        with ThreadPoolExecutor(max_workers=2) as executor:
            jobs = [executor.submit(asyncio.run, run(value)) for value in [1, 2]]
            result = await asyncio.to_thread(lambda: [job.result() for job in jobs])
        self.assertEqual(result, [1, 2])
        self.assertEqual(await asyncio.gather(flights.run('user1', lambda: run(3)), flights.run('user2', lambda: asyncio.sleep(.01, result=4))), [3, 4])

    async def test_http_session_batch_reads_one_cutoff_per_user_and_keeps_issued_times(self):
        import httpx
        from fastapi import FastAPI
        from api.routes import bot as routes
        from utils import account_security, dashboard_settings
        calls = {'personal': 0, 'global': 0}; cutoff = 100
        def personal(_): calls['personal'] += 1; time.sleep(.03); return cutoff
        def global_cutoff(): calls['global'] += 1; time.sleep(.03); return 50
        app = FastAPI(); app.include_router(routes.router, prefix='/bot')
        with patch.object(account_security, 'revoked_before', side_effect=personal), patch.object(dashboard_settings, 'revoked_before', side_effect=global_cutoff):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
                replies = await asyncio.gather(*(client.get(f'/bot/account/123/session-valid?issued_at_ms={stamp}') for stamp in [99, 101] * 20))
                self.assertEqual(calls, {'personal': 1, 'global': 1})
                self.assertEqual([reply.json()['valid'] for reply in replies], [False, True] * 20)
                cutoff = 200
                self.assertFalse((await client.get('/bot/account/123/session-valid?issued_at_ms=101')).json()['valid'])
                self.assertEqual(calls, {'personal': 2, 'global': 2})

    async def test_ban_reads_are_coalesced_and_new_ban_is_immediately_visible(self):
        from api.routes import access as routes
        calls = 0; banned = None
        async def lookup(_):
            nonlocal calls
            calls += 1; await asyncio.sleep(.02); return banned
        with patch.object(routes.access, 'load', return_value=None), patch.object(routes.access, 'get_ban', return_value=None), patch.object(routes.user_lookup, 'get_ban', side_effect=lookup):
            replies = await asyncio.gather(*(routes.check_user('123') for _ in range(30)))
            self.assertTrue(all(not reply['banned'] for reply in replies)); self.assertEqual(calls, 1)
            banned = {'reason': 'new ban'}
            self.assertTrue((await routes.check_user('123'))['banned']); self.assertEqual(calls, 2)


class RequestLogTests(unittest.TestCase):
    def test_success_noise_is_quiet_errors_and_slow_warnings_remain(self):
        policy = RequestLogPolicy(); logger = Mock()
        policy.emit(logger, 'GET', '/api/v1/bot/info', 200, 15)
        logger.warning.assert_not_called()
        with patch('api.request_logging.time.monotonic', return_value=10):
            for i in range(30): policy.emit(logger, 'GET', f'/api/v1/bot/account/{100+i}/session-valid', 200, 20000)
        self.assertEqual(logger.warning.call_count, 1)
        for status in [401, 403, 500, 500]: policy.emit(logger, 'GET', '/api/v1/bot/info', status, 1)
        self.assertEqual(logger.warning.call_count, 5)
        with patch('api.request_logging.time.monotonic', return_value=41):
            policy.emit(logger, 'GET', '/api/v1/bot/account/123/session-valid', 200, 17000)
        data = json.loads(logger.warning.call_args.args[0]); self.assertEqual(data['similar_slow_requests_suppressed'], 29)
        for i in range(300): policy.emit(logger, 'GET', f'/unique{i}', 200, 2000)
        self.assertLessEqual(len(policy._slow), 256)


if __name__ == '__main__': unittest.main()
