"""Slow storage must not stop Discord heartbeats or the website's login path."""
import asyncio
import json
import os
import sqlite3
from pathlib import Path
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'


class TicketRestorationTests(unittest.IsolatedAsyncioTestCase):
    async def test_slow_panel_storage_preserves_heartbeat_and_category_overrides(self):
        from cogs.commands.ticket import TicketCog, TicketDatabase
        from cogs.commands import ticket_workflow
        from utils import feature_gates
        with tempfile.TemporaryDirectory() as directory:
            db = TicketDatabase(str(Path(directory) / 'tickets.db'))
            db.execute('CREATE TABLE ticket_panels(panel_id INTEGER PRIMARY KEY,guild_id INTEGER,message_id INTEGER,panel_type TEXT,select_placeholder TEXT)')
            db.execute("INSERT INTO ticket_panels VALUES(1,42,100,'dropdown','Choose your case')")
            db.execute("INSERT INTO ticket_preferences VALUES(42,'panel',1,?)", (json.dumps({'active': False}),))
            for category_id in range(1, 11):
                db.execute('INSERT INTO ticket_categories(category_id,guild_id,panel_id,name,button_style) VALUES(?,42,1,?,1)', (category_id, f'Category {category_id}'))
            db.execute("INSERT INTO ticket_preferences VALUES(42,'category',1,?)", (json.dumps({'active': True}),))
            cog = TicketCog.__new__(TicketCog)
            cog.db = db
            main_thread = threading.get_ident()
            views, io_threads = [], []

            def add_view(view, *, message_id):
                self.assertEqual(threading.get_ident(), main_thread)
                self.assertEqual(message_id, 100)
                views.append(view)

            cog.bot = SimpleNamespace(wait_until_ready=AsyncMock(), add_view=add_view)
            cog.reconcile_counts = AsyncMock()
            one, all_rows = db.fetchone, db.fetchall
            def slow(callback):
                def call(*args):
                    io_threads.append(threading.get_ident())
                    time.sleep(.04)
                    return callback(*args)
                return call

            ticks = []
            stop = asyncio.Event()
            async def heartbeat():
                while not stop.is_set():
                    ticks.append(time.monotonic())
                    await asyncio.sleep(.005)
            ticker = asyncio.create_task(heartbeat())
            await asyncio.sleep(0)
            try:
                with patch.object(db, 'fetchone', side_effect=slow(one)), \
                        patch.object(db, 'fetchall', side_effect=slow(all_rows)), \
                        patch.object(feature_gates, 'can_configure_premium_guild', return_value=True), \
                        patch.object(ticket_workflow, 'migrate_lock_controls', new=AsyncMock()):
                    await cog.load_persistent_views()
            finally:
                stop.set()
                await ticker
                db.close()
            self.assertGreater(len(ticks), 10)
            self.assertLess(max(b-a for a,b in zip(ticks,ticks[1:])), .1)
            self.assertTrue(io_threads and all(thread != main_thread for thread in io_threads))
            self.assertEqual(len(views), 1)
            self.assertEqual([option.value for option in views[0].children[0].options], ['1'])
            self.assertEqual(views[0].children[0].placeholder, 'Choose your case')


class PremiumSchemaTests(unittest.TestCase):
    def test_status_reads_do_not_repeat_migrations_or_cache_grants(self):
        from utils import premium_membership as premium
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(premium, 'DB_PATH', str(Path(directory) / 'premium.db')), \
                patch.object(premium, '_schema_key', None), \
                patch.object(premium, '_tester_access', return_value=False), \
                patch.object(premium, '_initialize', wraps=premium._initialize) as initialize:
            self.assertFalse(premium.account_status('123')['premium'])
            premium.grant_custom('123', None)
            self.assertTrue(premium.account_status('123')['premium'])
            premium.revoke('123')
            self.assertFalse(premium.account_status('123')['premium'])
            self.assertEqual(initialize.call_count, 1)


class WebsiteIndependenceTests(unittest.IsolatedAsyncioTestCase):
    async def test_health_reports_blocked_gateway_even_when_discord_ready_flag_is_true(self):
        from api import dependencies, server
        loop = asyncio.new_event_loop()
        thread = threading.Thread(target=loop.run_forever)
        thread.start()
        blocked, release = threading.Event(), threading.Event()
        requested = []
        class Dashboard:
            async def __aenter__(self):
                return self
            async def __aexit__(self, *args):
                pass
            async def get(self, url):
                requested.append(url)
                return SimpleNamespace(status_code=200, json=lambda: {'status':'ok'})
        app = server.create_app()
        app.state.bot = SimpleNamespace(is_ready=lambda: True)
        health = next(route.endpoint for route in app.routes if getattr(route, 'path', '') == '/health')
        def block():
            blocked.set()
            release.wait(5)
        try:
            with patch.object(server.httpx, 'AsyncClient', return_value=Dashboard()), \
                    patch.object(dependencies, '_bot_loop', loop), \
                    patch.object(server.feature_flags, 'is_enabled', return_value=True):
                payload = await health()
                self.assertTrue(payload['bot_responsive'])
                loop.call_soon_threadsafe(block)
                self.assertTrue(await asyncio.to_thread(blocked.wait, 1))
                response = await asyncio.wait_for(health(), 1.5)
                self.assertEqual(response.status_code, 503)
                payload = json.loads(response.body)
                self.assertTrue(payload['bot_ready'])
                self.assertFalse(payload['bot_responsive'])
                self.assertEqual(payload['dashboard'], 'online')
                release.set()
                await asyncio.sleep(.02)
                self.assertTrue((await health())['bot_responsive'])
                self.assertTrue(all(url.endswith('/api/health') for url in requested))
        finally:
            release.set()
            loop.call_soon_threadsafe(loop.stop)
            await asyncio.to_thread(thread.join, 2)
            loop.close()

    async def test_critical_routes_work_while_discord_is_blocked_and_keep_api_auth(self):
        import httpx
        from fastapi import Depends, FastAPI
        from api import dependencies
        from api.loop_bridge import BotLoopMiddleware
        from api.routes import bot, cookies
        from utils import account_preferences, account_security, dashboard_settings, cookie_consent

        loop = asyncio.new_event_loop()
        thread = threading.Thread(target=loop.run_forever)
        thread.start()
        blocked, release = threading.Event(), threading.Event()
        def block():
            blocked.set()
            release.wait(5)
        loop.call_soon_threadsafe(block)
        await asyncio.to_thread(blocked.wait, 1)
        app = FastAPI(dependencies=[Depends(dependencies.verify_api_key)])
        app.include_router(bot.router, prefix='/api/v1/bot')
        app.include_router(cookies.router, prefix='/api/v1/cookies')
        app.add_middleware(BotLoopMiddleware, loop_provider=lambda: loop)
        app.dependency_overrides[dependencies.get_bot] = lambda: SimpleNamespace(
            _connection=SimpleNamespace(guilds=[]), commands=[], cogs={}, tree=None,
            walk_commands=lambda: [], latency=.1,
        )
        try:
            with patch.dict(os.environ, {'DASHBOARD_API_KEY': 'Synthetic-loop-key-Q8n2xD4aP9mL1tB7rV0sJ6'}), \
                    patch.object(account_preferences, 'get', return_value={'theme': 'dark'}), \
                    patch.object(account_security, 'revoked_before', return_value=0), \
                    patch.object(dashboard_settings, 'revoked_before', return_value=0), \
                    patch.object(cookie_consent, 'record', return_value={'ok':True,'neu':True,'consent':{}}):
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
                    for path in ('/bot/numbers', '/bot/account/123/preferences', '/bot/account/123/session-valid'):
                        response = await asyncio.wait_for(client.get('/api/v1'+path, headers={'Authorization':'Bearer Synthetic-loop-key-Q8n2xD4aP9mL1tB7rV0sJ6'}), 1)
                        self.assertEqual(response.status_code, 200, response.text)
                    rejected = await asyncio.wait_for(client.get('/api/v1/bot/numbers'), 1)
                    self.assertEqual(rejected.status_code, 401)
                    response = await asyncio.wait_for(client.post('/api/v1/cookies/consent',
                        headers={'Authorization':'Bearer Synthetic-loop-key-Q8n2xD4aP9mL1tB7rV0sJ6'}, json={'besucher_id':'12345678-1234-4234-8234-123456789abc'}), 1)
                    self.assertEqual(response.status_code, 200, response.text)
                    self.assertFalse(release.is_set())
        finally:
            release.set()
            loop.call_soon_threadsafe(loop.stop)
            await asyncio.to_thread(thread.join, 2)
            loop.close()

    async def test_real_api_handles_busy_auth_and_firewall_without_rethrowing_or_allowing(self):
        import httpx
        from api import server,dependencies,storage_errors
        from utils import account_security,firewall,dashboard_settings
        app=server.create_app()
        api=next(route.app for route in app.routes if getattr(route,'path','')=='/api/v1')
        api.dependency_overrides[dependencies.verify_api_key]=lambda:None
        api.dependency_overrides[server.api_rate_limit]=lambda:None
        with patch.object(account_security,'revoked_before',side_effect=sqlite3.OperationalError('database is locked')),patch.object(dashboard_settings,'revoked_before',return_value=0),patch.object(storage_errors,'_next_warning',0),patch.object(storage_errors.LOG,'warning') as warning:
            # raise_app_exceptions stays True: Starlette must handle the error,
            # rather than only sending 503 and re-raising it into Uvicorn logs.
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://127.0.0.1') as client:
                response=await client.get('/api/v1/bot/account/123/session-valid')
                self.assertEqual(response.status_code,503,response.text)
                self.assertEqual(response.json()['code'],'storage_busy')
                self.assertNotIn('valid',response.json())
                with patch.object(firewall,'evaluate',side_effect=sqlite3.OperationalError('database is locked')):
                    response=await client.get('/api/v1/bot/numbers',headers={'x-firewall-client-ip':'203.0.113.40'})
                    self.assertEqual(response.status_code,503,response.text)
                storage_warnings = [call for call in warning.call_args_list if str(call.args[0]).startswith('Storage contention:')]
                self.assertEqual(len(storage_warnings),1)


if __name__ == '__main__':
    unittest.main()
