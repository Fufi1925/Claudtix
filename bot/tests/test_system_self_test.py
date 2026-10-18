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


class SelfTestTests(unittest.IsolatedAsyncioTestCase):
    async def test_only_exact_user_id_can_run_even_for_other_bot_owners(self):
        from cogs.commands.system_self_test import SystemSelfTest
        from utils import system_self_test
        cog = SystemSelfTest(SimpleNamespace())
        with patch.object(system_self_test,'run',new=AsyncMock()) as run:
            for uid in (1, 870179991462236170, 1303627964734246945):
                message = SimpleNamespace(author=SimpleNamespace(id=uid,bot=False), reply=AsyncMock())
                await cog.run_for(message)
                message.reply.assert_not_awaited()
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
        message = SimpleNamespace(author=SimpleNamespace(id=system_self_test.USER_ID,bot=False),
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
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test_timeout_fixture.py'
            path.write_text('import time\ntime.sleep(30)\n')
            result = await system_self_test.isolated_test(path, timeout=.1)
            self.assertEqual(result['status'],'timeout')

    async def test_runtime_trigger_ignores_guild_prefix_and_consumes_private_command(self):
        from core.universitybot import universitybot
        from utils.system_self_test import USER_ID
        cog = SimpleNamespace(run_for=AsyncMock())
        bot = SimpleNamespace(get_cog=lambda _: cog, process_commands=AsyncMock())
        message = SimpleNamespace(author=SimpleNamespace(id=USER_ID,bot=False), content='>test-all',guild=None)
        await universitybot.on_message(bot,message)
        cog.run_for.assert_awaited_once_with(message)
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
