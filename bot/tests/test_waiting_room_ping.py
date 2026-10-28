"""Original component-card notification: one message, mentions only on creation."""
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


class PingTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.previous = Path.cwd()
        os.chdir(self.temp.name)
        self.addCleanup(os.chdir, self.previous)
        environment = patch.dict(os.environ, {'PATH': os.defpath, 'PYTHON_DOTENV_DISABLED': '1', 'DATA_DIR': self.temp.name}, clear=True)
        environment.start()
        self.addCleanup(environment.stop)
        from utils import support_cases, support_queue, support_case_service
        self.db, self.service = support_cases, support_case_service
        database = patch.object(support_cases, 'DB_PATH', str(Path(self.temp.name) / 'support.db'))
        database.start()
        self.addCleanup(database.stop)
        await self.db.setup()
        self.role = SimpleNamespace(id=42, mention='<@&42>', mentionable=True)
        self.target = SimpleNamespace(send=AsyncMock(return_value=SimpleNamespace(id=900)),
            get_partial_message=Mock(return_value=SimpleNamespace(edit=AsyncMock())))
        self.guild = SimpleNamespace(id=7, get_role=lambda ident: self.role if ident == 42 else None,
            get_channel=lambda _: self.target)
        self.cases = self.service.SupportCases(SimpleNamespace(client=SimpleNamespace()))
        self.cases.notification = AsyncMock(return_value=([], 42))
        for change in [patch.object(self.service.discord, 'TextChannel', SimpleNamespace),
                       patch.object(self.service, 'artwork', return_value={}),
                       patch.object(support_queue, 'banner_enabled', return_value=False)]:
            change.start()
            self.addCleanup(change.stop)

    async def publish(self, row):
        await self.cases.publish(self.guild, row, {'notes_enabled': False})

    async def test_role_ping_is_at_top_of_original_card_without_second_message(self):
        row = await self.db.create(7, 8, 9, 'de')
        await self.publish(row)
        self.target.send.assert_awaited_once()
        call = self.target.send.await_args
        self.assertEqual(call.args, ())
        self.assertNotIn('content', call.kwargs)
        card = call.kwargs['view'].to_components()
        self.assertEqual(card[0]['components'][0]['content'], '<@&42>')
        allowed = call.kwargs['allowed_mentions'].to_dict()
        self.assertEqual(allowed['roles'], [42])
        self.assertEqual(allowed['users'], [])
        self.assertNotIn('everyone', allowed['parse'])
        row = await self.db.get(row['id'])
        await self.publish(row)
        self.target.send.assert_awaited_once()
        edit = self.target.get_partial_message().edit
        edit.assert_awaited_once()
        self.assertEqual(edit.await_args.kwargs['allowed_mentions'].to_dict()['parse'], [])

    async def test_duty_mentions_stay_inside_original_card(self):
        self.cases.notification.return_value = (['100', '101'], None)
        await self.publish(await self.db.create(7, 8, 9, 'de'))
        self.target.send.assert_awaited_once()
        call = self.target.send.await_args
        self.assertEqual(call.kwargs['view'].to_components()[0]['components'][0]['content'], '<@100> <@101>')
        allowed = call.kwargs['allowed_mentions'].to_dict()
        self.assertEqual(allowed['users'], [100, 101])
        self.assertEqual(allowed['roles'], [])

    async def test_no_recipient_keeps_single_case_card_without_ping(self):
        self.cases.notification.return_value = ([], None)
        await self.publish(await self.db.create(7, 8, 9, 'de'))
        self.target.send.assert_awaited_once()
        allowed = self.target.send.await_args.kwargs['allowed_mentions'].to_dict()
        self.assertEqual(allowed['roles'], [])
        self.assertEqual(allowed['users'], [])
        self.assertNotIn('everyone', allowed['parse'])

    async def test_previous_extra_columns_are_preserved_without_new_notifications(self):
        import aiosqlite
        row = await self.db.create(7, 8, 9, 'de')
        row = await self.db.update(row['id'], message_id=900, send_attempted=1,
                                   notification_ready=1, notify_role_id=42)
        async with aiosqlite.connect(self.db.DB_PATH) as db:
            await db.execute('ALTER TABLE support_cases ADD COLUMN ping_message_id INTEGER')
            await db.execute('ALTER TABLE support_cases ADD COLUMN ping_attempted INTEGER DEFAULT 0')
            await db.execute('UPDATE support_cases SET ping_message_id=901')
            await db.commit()
        await self.db.setup()
        await self.publish(await self.db.get(row['id']))
        self.target.send.assert_not_awaited()
        retained = await self.db.get(row['id'])
        self.assertEqual(retained['message_id'], 900)
        self.assertEqual(retained['ping_message_id'], 901)
        self.assertEqual(retained['ping_attempted'], 0)


if __name__ == '__main__': unittest.main()
