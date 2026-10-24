"""Run real setup_hook and API lifespan concurrently, with no Discord login."""
import asyncio
import faulthandler
import json
import os
import socket
import sys
import threading
import time

sys.path.insert(0, sys.argv[1])
os.environ['TOKEN'] = 'x'
os.environ['DASHBOARD_API_KEY'] = 'local-startup-probe'
os.environ['CLOUDTIX_EMOJI_SYNC'] = 'false'
original_connect = socket.socket.connect


def local_only(self, address):
    if isinstance(address, tuple) and address[0] not in {'localhost', '127.0.0.1', '::1'}:
        raise OSError('External network disabled during startup verification')
    return original_connect(self, address)


socket.socket.connect = local_only
from database.runtime import install_if_enabled
install_if_enabled()
from database import runtime as storage_runtime
postlogin = False
sync_storage = []
original_operation = storage_runtime.Connection._operation


def record_operation(connection, operation, **kwargs):
    if postlogin:
        try:
            asyncio.get_running_loop()
            sync_storage.append(connection._path)
        except RuntimeError:
            pass
    return original_operation(connection, operation, **kwargs)


storage_runtime.Connection._operation = record_operation
import discord
import httpx
from core.universitybot import universitybot
from api.dependencies import set_bot, set_bot_loop
from api.server import create_app
from utils import branding


async def no_discord_branding(*args):
    return None


branding.sync_discord_branding = no_discord_branding


async def main():
    global postlogin
    bot = universitybot()
    done = threading.Event()
    ready = threading.Event()
    results = {'requests': [], 'errors': []}
    set_bot(bot)
    set_bot_loop(asyncio.get_running_loop())
    bot._connection.user = discord.ClientUser(state=bot._connection, data={
        'id': '1303627964734246944', 'username': 'startup-test',
        'discriminator': '0', 'avatar': None, 'bot': True,
    })
    app = create_app()
    app.state.bot = bot

    async def api():
        try:
            async with app.router.lifespan_context(app):
                ready.set()
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
                    while not done.is_set():
                        started = time.monotonic()
                        response = await client.post('/api/v1/firewall/check',
                            headers={'Authorization': 'Bearer local-startup-probe'},
                            json={'ip': '198.51.100.7', 'path': '/'})
                        results['requests'].append((response.status_code, time.monotonic()-started))
                        await asyncio.sleep(.1)
        except Exception as error:
            results['errors'].append(type(error).__name__)
            ready.set()

    thread = threading.Thread(target=lambda: asyncio.run(api()), daemon=True)
    thread.start()
    started = time.monotonic()
    try:
        async with bot:
            await bot.setup_hook()
            loaded_cogs = len(bot.cogs)
            assert loaded_cogs >= 130 and 'cogs' in bot.extensions
            postlogin_report = {}
            if os.getenv('CLOUDTIX_TEST_POSTLOGIN') == '1':
                for number in range(117):
                    guild = discord.Guild(state=bot._connection, data={
                        'id': str(200000000000000000+number), 'name': f'Local test {number}',
                        'roles': [], 'channels': [], 'emojis': [], 'features': [],
                        'owner_id': '1303627964734246944', 'member_count': 0,
                    })
                    bot._connection._add_guild(guild)
                ticks = []
                async def ticker():
                    while True:
                        ticks.append(time.monotonic())
                        await asyncio.sleep(.01)
                ticker_task = asyncio.create_task(ticker())
                postlogin = True
                bot._ready.set()
                bot.dispatch('ready')
                try:
                    await asyncio.sleep(20)
                finally:
                    ticker_task.cancel()
                    await asyncio.gather(ticker_task, return_exceptions=True)
                max_gap = max((b-a for a,b in zip(ticks,ticks[1:])), default=0)
                postlogin_report = {'max_loop_gap': max_gap, 'sync_storage': sync_storage,
                                    'guilds': len(bot._connection.guilds)}
                assert len(ticks) > 100 and max_gap < .5, postlogin_report
                assert not sync_storage, postlogin_report
            # Keep the Discord loop available while the API finishes/cleans up.
            assert await asyncio.to_thread(ready.wait, 20), 'API startup timed out'
            await asyncio.sleep(.5)
            done.set()
            await asyncio.to_thread(thread.join, 20)
            assert not thread.is_alive(), 'API shutdown stalled'
        assert not results['errors'], str(results['errors'])
        assert results['requests'] and all(status == 200 for status, _ in results['requests'])
        report = {'cogs': loaded_cogs, 'startup_seconds': round(time.monotonic()-started, 3),
                  'firewall_requests': len(results['requests']),
                  'max_firewall_seconds': round(max(value for _, value in results['requests']), 3)}
        report.update(postlogin_report)
        print('STARTUP_PROBE ' + json.dumps(report), flush=True)
    finally:
        done.set()


try:
    faulthandler.dump_traceback_later(15)
    asyncio.run(main())
except BaseException:
    import traceback
    traceback.print_exc()
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(1)
sys.stdout.flush()
faulthandler.cancel_dump_traceback_later()
os._exit(0)
