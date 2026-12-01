import asyncio
import io
import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'
OWNER = 111111111111111111
os.environ['OWNER_IDS'] = str(OWNER)
os.environ['SELF_TEST_OWNER_IDS'] = str(OWNER)


class SelfTestTests(unittest.IsolatedAsyncioTestCase):
    async def test_server_check_only_replies_to_the_test_server_owner(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test

        cog = SystemSelfTest(SimpleNamespace(latency=0.05, cogs={}, is_ready=lambda: True))
        permissions = SimpleNamespace(view_channel=True, connect=True, speak=True)
        voice = SimpleNamespace(id=123, permissions_for=lambda member: permissions)
        guild = SimpleNamespace(id=system_self_test.TEST_SERVER_ID, owner_id=OWNER,
                                me=object(), voice_channels=[voice])
        author = SimpleNamespace(id=OWNER, bot=False)
        message = SimpleNamespace(author=author, guild=None, reply=AsyncMock())

        await cog.check_test_server(message)
        message.guild = guild
        author.id = OWNER + 1
        await cog.check_test_server(message)
        author.id = OWNER
        guild.id += 1
        await cog.check_test_server(message)
        message.reply.assert_not_awaited()

        guild.id = system_self_test.TEST_SERVER_ID
        async def run_storage(callback, *, timeout):
            return callback()

        with patch("database.runtime.enabled", return_value=False), \
                patch("cogs.commands.system_self_test.bounded_work", side_effect=run_storage):
            await cog.check_test_server(message)
            await cog.check_test_server(message)
        message.reply.assert_awaited_once()
        components = str(message.reply.call_args.kwargs["view"].to_components())
        self.assertIn("<#123>", components)
        self.assertIn("PostgreSQL-Modus inaktiv", components)

    async def test_only_exact_user_id_can_run_even_for_other_bot_owners(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test
        cog = SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',new=AsyncMock()) as run:
            for uid in (1, 870179991462236170, 1303627964734246945):
                message = SimpleNamespace(author=SimpleNamespace(id=uid,bot=False), reply=AsyncMock())
                await cog.run_for(message)
                await cog.start_for(message)
                message.reply.assert_not_awaited()
                self.assertIsNone(cog.job)
            run.assert_not_awaited()

    async def test_authorized_result_contains_real_v2_file_component_and_json(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test
        import discord
        report = {'errors':[], 'tests':[{'file':'test_ticket_action_dispatch.py','status':'pass'}]}
        status = SimpleNamespace(edit=AsyncMock())
        sent = []
        async def reply(**kwargs):
            if 'file' in kwargs:
                sent.append((kwargs['view'].to_components(), kwargs['file'].fp.read()))
            return status
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),
            guild=None, reply=AsyncMock(side_effect=reply))
        cog = SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',new=AsyncMock(return_value=report)):
            await cog.run_for(message)
        self.assertEqual(json.loads(sent[0][1]), report)
        self.assertIn('attachment://cloudtix-test-all.json', str(sent[0][0]))
        self.assertIn("'type': 13", str(sent[0][0]))
        self.assertFalse(cog.running)

    async def test_isolated_test_strips_credentials_and_blocks_child_and_grandchild_network(self):
        from utils import system_self_test
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test_isolation_fixture.py'
            path.write_text('''
import os, socket, subprocess, sys
assert not any(key in os.environ for key in ('TOKEN','AIVEN_DATABASE_URL','DASHBOARD_API_KEY','FAKE_PRIVATE_KEY'))
assert not os.path.exists(os.path.join(os.path.dirname(__file__),'..','.env'))
try:
    socket.create_connection(('127.0.0.1',8080),timeout=.1)
except PermissionError: pass
else: raise AssertionError('Child network was allowed')
result=subprocess.run([sys.executable,'-c',"import socket; socket.create_connection(('127.0.0.1',8080),timeout=.1)"],capture_output=True,text=True)
assert result.returncode != 0 and 'Network disabled' in result.stderr
print('Isolation passed')
''')
            with patch.dict(os.environ, {'TOKEN':'test-secret-not-inherited', 'FAKE_PRIVATE_KEY':'test-secret'}):
                result = await system_self_test.isolated_test(path)
            self.assertEqual(result['status'],'pass',result['output_tail'])

    async def test_timeouts_are_reported_and_children_are_terminated(self):
        from utils import system_self_test
        from utils import self_test_process
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test_timeout_fixture.py'
            path.write_text('import time\ntime.sleep(30)\n')
            processes = []
            spawn = self_test_process.spawn
            def capture(*args, **kwargs):
                pid = spawn(*args, **kwargs)
                processes.append(pid)
                return pid
            with patch.object(system_self_test,'BOT_ROOT',Path(directory)), \
                    patch.object(self_test_process,'spawn',side_effect=capture):
                result = await system_self_test.isolated_test(path, timeout=1)
            self.assertEqual(result['status'],'timeout')
            self.assertTrue(processes)
            with self.assertRaises(ProcessLookupError):
                os.kill(processes[0],0)

    async def test_source_preparation_is_bounded_and_does_not_copy_runtime_data(self):
        from utils import system_self_test
        from utils import self_test_process
        import threading
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'tests').mkdir()
            path = root/'tests'/'test_copy_fixture.py'
            path.write_text('assert True\n')
            (root/'data').mkdir()
            (root/'data'/'private.py').write_text("raise AssertionError('Runtime data copied')")
            copied = []
            original = self_test_process.shutil.copyfile
            def capture(source, target):
                copied.append(str(source))
                return original(source,target)
            with patch.object(system_self_test,'BOT_ROOT',root), \
                    patch.object(self_test_process.shutil,'copyfile',side_effect=capture):
                result = await system_self_test.isolated_test(path)
            self.assertEqual(result['status'],'pass',result)
            self.assertFalse(any('private.py' in item for item in copied))
            release = threading.Event()
            def stalled(source,target):
                release.wait(.5)
                return original(source,target)
            started = asyncio.get_running_loop().time()
            with patch.object(system_self_test,'BOT_ROOT',root), \
                    patch.object(self_test_process.shutil,'copyfile',side_effect=stalled):
                result = await system_self_test.isolated_test(path,timeout=.05)
                release.set()
            self.assertEqual(result['status'],'timeout')
            self.assertLess(asyncio.get_running_loop().time()-started,2)

    async def test_total_watchdog_returns_file_and_clears_running_after_stalled_audit(self):
        from cogs.commands import system_self_test as command
        from utils import system_self_test
        status = SimpleNamespace(edit=AsyncMock())
        reports = []
        cancelled = asyncio.Event()
        async def stalled(*args):
            try:
                await asyncio.Event().wait()
            finally:
                cancelled.set()
        async def reply(**kwargs):
            if 'file' in kwargs:
                reports.append(json.loads(kwargs['file'].fp.read()))
            return status
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),guild=None,reply=AsyncMock(side_effect=reply))
        cog = command.SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',side_effect=stalled), \
                patch.object(command,'TOTAL_TIMEOUT',.06), patch.object(command,'STATUS_INTERVAL',.01):
            await asyncio.wait_for(cog.run_for(message),1)
        await asyncio.wait_for(cancelled.wait(),.2)
        self.assertEqual(reports[0]['errors'][0]['error'],'TimeoutError')
        self.assertFalse(cog.running)
        self.assertGreaterEqual(status.edit.await_count,3)

    async def test_default_run_gives_each_discovered_file_its_full_window(self):
        from utils import system_self_test

        bot = SimpleNamespace(cogs={}, walk_commands=lambda: [], tree=SimpleNamespace(walk_commands=lambda: []),
                              is_ready=lambda: True, latency=.1)
        files = [Path('test_first.py'), Path('test_v2_buttons.py'), Path('test_last.py')]

        async def worker(callback, *args, timeout):
            return callback(*args)

        async def isolated(path, *, timeout):
            return {'file': path.name, 'status': 'pass', 'seconds': timeout}

        with patch.object(system_self_test, 'test_files', return_value=files), \
                patch.object(system_self_test, 'bounded_work', side_effect=worker), \
                patch.object(system_self_test, 'source_inventory', return_value=[]), \
                patch.object(system_self_test, 'release_diagnostic_memory'), \
                patch.object(system_self_test, 'storage_audit', return_value={'databases': [], 'stored_panels': []}), \
                patch.object(system_self_test, 'isolated_test', side_effect=isolated):
            report = await system_self_test.run(bot, None, AsyncMock())
        self.assertEqual([item['file'] for item in report['tests']], [path.name for path in files])
        self.assertEqual([item['seconds'] for item in report['tests']], [40, 75, 40])

    async def test_stalled_storage_phase_is_reported_and_tests_still_advance(self):
        from utils import system_self_test
        import time
        bot = SimpleNamespace(cogs={},walk_commands=lambda:[],tree=SimpleNamespace(walk_commands=lambda:[]),is_ready=lambda:True,latency=.1)
        def stalled(*args):
            time.sleep(.2)
            return {'databases':[], 'stored_panels':[]}
        progress = AsyncMock()
        fixture = Path('test_fixture.py')
        with patch.object(system_self_test,'source_inventory',return_value=[]), \
                patch.object(system_self_test,'storage_audit',side_effect=stalled), \
                patch.object(system_self_test,'release_diagnostic_memory'), \
                patch.object(system_self_test,'test_files',return_value=[fixture]), \
                patch.object(system_self_test,'isolated_test',new=AsyncMock(return_value={'file':fixture.name,'status':'pass'})):
            report = await system_self_test.run(bot,None,progress,phase_timeout=.03)
        self.assertEqual(report['errors'][0]['error'],'TimeoutError')
        self.assertEqual(report['tests'][0]['status'],'pass')
        self.assertIn(1,[item.args[1] for item in progress.await_args_list])

    async def test_deleted_trigger_message_falls_back_to_channel_with_complete_file(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test
        import discord
        status = SimpleNamespace(edit=AsyncMock())
        gone = discord.NotFound(SimpleNamespace(status=404,reason='Not Found'),'Unknown message')
        sent = []
        async def channel_send(**kwargs):
            sent.append(json.loads(kwargs['file'].fp.read()))
            return status
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),guild=None,
            reply=AsyncMock(side_effect=[status,gone]),channel=SimpleNamespace(send=AsyncMock(side_effect=channel_send)))
        cog = SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',new=AsyncMock(return_value={'errors':[],'tests':[]})):
            await cog.run_for(message)
        self.assertEqual(len(sent),1)
        self.assertEqual(sent[0]['tests'],[])
        self.assertIsNone(cog.pending_delivery)
        self.assertIn('Gesamtcheck beendet',str(status.edit.call_args.kwargs['view'].to_components()))

    async def test_failed_delivery_keeps_report_and_retry_does_not_repeat_tests(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test
        import discord
        status = SimpleNamespace(edit=AsyncMock())
        error = discord.HTTPException(SimpleNamespace(status=500,reason='Internal Error'),'Upload failed')
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False,send=AsyncMock(side_effect=error)),
            guild=None,reply=AsyncMock(side_effect=[status,error]),channel=SimpleNamespace(send=AsyncMock(side_effect=error)))
        cog = SystemSelfTest(SimpleNamespace())
        report = {'errors':[],'tests':[{'file':'test.py','status':'pass'}]}
        with patch.object(system_self_test,'run',new=AsyncMock(return_value=report)) as run:
            await asyncio.wait_for(cog.run_for(message), 2)
            self.assertFalse(cog.running)
            self.assertIsNotNone(cog.pending_delivery)
            self.assertIn('Abschluss fehlgeschlagen',str(status.edit.call_args.kwargs['view'].to_components()))
            payloads = []
            async def retry(**kwargs):
                if 'file' in kwargs:
                    payloads.append(json.loads(kwargs['file'].fp.read()))
                return status
            message.reply = AsyncMock(side_effect=retry)
            await cog.run_for(message)
            run.assert_awaited_once()
        self.assertIsNone(cog.pending_delivery)
        self.assertEqual(payloads[0]['tests'],report['tests'])

    async def test_report_generation_keeps_status_alive_and_finishes_on_error(self):
        from cogs.commands import system_self_test as command
        from utils import system_self_test
        import threading
        status = SimpleNamespace(edit=AsyncMock())
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),guild=None,reply=AsyncMock(return_value=status))
        entered = threading.Event()
        released = threading.Event()
        def slow_report(report):
            entered.set()
            released.wait(1)
            raise ValueError('invalid report fixture')
        cog = command.SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',new=AsyncMock(return_value={'errors':[],'tests':[]})), \
                patch.object(system_self_test,'attachment',side_effect=slow_report), \
                patch.object(command,'STATUS_INTERVAL',.01):
            task = asyncio.create_task(cog.run_for(message))
            while not entered.is_set():
                await asyncio.sleep(.01)
            previous = status.edit.await_count
            await asyncio.sleep(.04)
            self.assertGreater(status.edit.await_count,previous)
            released.set()
            await asyncio.wait_for(task,1)
        self.assertFalse(cog.running)
        self.assertIn('Abschluss fehlgeschlagen',str(status.edit.call_args.kwargs['view'].to_components()))

    async def test_background_job_outlives_gateway_event_and_blocks_duplicates(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test
        status = SimpleNamespace(edit=AsyncMock())
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),guild=None,reply=AsyncMock(return_value=status))
        release = asyncio.Event()
        started = asyncio.Event()
        async def audit(*args):
            started.set()
            await release.wait()
            return {'errors':[],'tests':[]}
        cog = SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',side_effect=audit) as run:
            await asyncio.wait_for(cog.start_for(message),1)
            await asyncio.wait_for(started.wait(),1)
            self.assertFalse(cog.job.done())
            await cog.start_for(message)
            run.assert_awaited_once()
            release.set()
            await asyncio.wait_for(cog.job,1)
        self.assertFalse(cog.running)
        self.assertIsNone(cog.job.exception())

    async def test_non_http_status_error_does_not_stop_heartbeat_or_report(self):
        from cogs.commands import system_self_test as command
        from utils import system_self_test
        status = SimpleNamespace(edit=AsyncMock(side_effect=[ValueError('status fixture'),None,None,None,None,None]))
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),guild=None,reply=AsyncMock(return_value=status))
        async def audit(*args):
            await asyncio.sleep(.04)
            return {'errors':[],'tests':[]}
        cog = command.SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',side_effect=audit),patch.object(command,'STATUS_INTERVAL',.01):
            await cog.run_for(message)
        self.assertGreaterEqual(status.edit.await_count,3)
        self.assertEqual(message.reply.await_count,2)

    async def test_deleted_status_is_replaced_without_restarting_audit(self):
        from cogs.commands import system_self_test as command
        from utils import system_self_test
        import discord
        gone = discord.NotFound(SimpleNamespace(status=404,reason='Not Found'),'Unknown message')
        old = SimpleNamespace(edit=AsyncMock(side_effect=gone))
        replacement = SimpleNamespace(edit=AsyncMock())
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),guild=None,
            reply=AsyncMock(side_effect=[old,replacement,replacement]))
        async def audit(*args):
            await asyncio.sleep(.04)
            return {'errors':[],'tests':[]}
        cog = command.SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',side_effect=audit) as run,patch.object(command,'STATUS_INTERVAL',.01):
            await cog.run_for(message)
            run.assert_awaited_once()
        self.assertEqual(message.reply.await_count,3)
        self.assertIn('Gesamtcheck beendet',str(replacement.edit.call_args.kwargs['view'].to_components()))

    async def test_cog_unload_cancels_job_with_visible_terminal_status(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test
        status = SimpleNamespace(edit=AsyncMock())
        message = SimpleNamespace(author=SimpleNamespace(id=OWNER,bot=False),guild=None,reply=AsyncMock(return_value=status))
        entered = asyncio.Event()
        async def audit(*args):
            entered.set()
            await asyncio.Event().wait()
        cog = SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',side_effect=audit):
            await cog.start_for(message)
            await asyncio.wait_for(entered.wait(),1)
            cog.cog_unload()
            await asyncio.gather(cog.job,return_exceptions=True)
        self.assertTrue(cog.job.cancelled())
        self.assertFalse(cog.running)
        self.assertIn('Gesamtcheck unterbrochen',str(status.edit.call_args.kwargs['view'].to_components()))

    async def test_runtime_trigger_ignores_guild_prefix_and_consumes_private_command(self):
        from core.universitybot import universitybot
        USER_ID = OWNER
        cog = SimpleNamespace(start_for=AsyncMock())
        bot = SimpleNamespace(get_cog=lambda _: cog, process_commands=AsyncMock())
        message = SimpleNamespace(author=SimpleNamespace(id=USER_ID,bot=False), content='>test-all',guild=None)
        await universitybot.on_message(bot,message)
        cog.start_for.assert_awaited_once_with(message)
        bot.process_commands.assert_not_awaited()

    async def test_complete_report_maps_observed_function_calls_without_claiming_full_coverage(self):
        from utils import system_self_test
        bot = SimpleNamespace(cogs={}, walk_commands=lambda: [],
            tree=SimpleNamespace(walk_commands=lambda: []), is_ready=lambda: True, latency=.1)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test_function_coverage_fixture.py'
            path.write_text("from utils.component_emojis import label_emoji\nassert label_emoji('Support')[0] == 'Support'\n")
            with patch.object(system_self_test,'test_files',return_value=[path]), \
                    patch.object(system_self_test,'storage_audit',return_value={'databases':[], 'stored_panels':[]}):
                report = await system_self_test.run(bot,None,AsyncMock())
            self.assertEqual(report['tests'][0]['status'],'pass',report['tests'][0]['output_tail'])
            module = next(row for row in report['source_modules'] if row['path']=='utils/component_emojis.py')
            called = next(row for row in module['functions'] if row['name']=='label_emoji')
            self.assertEqual(called['execution'],'called_in_isolated_test')
            self.assertTrue(any(row['execution']=='not_executed' for row in module['functions']))


if __name__ == '__main__':
    unittest.main()
