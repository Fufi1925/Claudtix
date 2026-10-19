"""Audit real links and display cards without executing Discord actions."""
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import system_self_test as checks
import discord


class PanelAuditTests(unittest.IsolatedAsyncioTestCase):
    def fixtures(self):
        permissions = SimpleNamespace(view_channel=True, read_message_history=True, send_messages=True)
        message = SimpleNamespace(id=30, author=SimpleNamespace(id=1), flags=SimpleNamespace(components_v2=True))
        channel = SimpleNamespace(fetch_message=AsyncMock(return_value=message), permissions_for=lambda _: permissions)
        guild = SimpleNamespace(id=2, me=object(), get_channel=lambda _: channel)
        bot = SimpleNamespace(user=SimpleNamespace(id=1), get_cog=lambda _: None,
            _connection=SimpleNamespace(_view_store=SimpleNamespace(_views={}, _dynamic_items={})))
        return bot, guild, channel, {'channel_id': '20', 'message_id': '30', 'table': 'verification_config'}

    async def test_oauth_link_is_a_valid_control_without_callback_or_external_request(self):
        bot, guild, channel, panel = self.fixtures()
        view = discord.ui.LayoutView()
        view.add_item(discord.ui.ActionRow(discord.ui.Button(label='Verify', url='https://discord.com/oauth2/authorize?client_id=123')))
        with patch.object(discord.ui.LayoutView, 'from_message', return_value=view):
            results = await checks.panel_audit(bot, guild, [panel])
        self.assertEqual(results[0]['status'], 'pass', results)
        self.assertEqual(results[0]['components'][0]['kind'], 'link')
        self.assertFalse(results[0]['components'][0]['action_executed'])
        self.assertNotIn('client_id', str(results[0]))

    async def test_display_card_passes_but_interactive_panel_without_controls_warns(self):
        bot, guild, channel, panel = self.fixtures()
        with patch.object(discord.ui.LayoutView, 'from_message', return_value=discord.ui.LayoutView()):
            display = await checks.panel_audit(bot, guild, [{**panel, 'display_only': True}])
            interactive = await checks.panel_audit(bot, guild, [panel])
        self.assertEqual(display[0]['status'], 'pass')
        self.assertEqual(interactive[0]['status'], 'warning')

    async def test_private_reference_is_explicitly_unchecked_and_public_404_still_fails(self):
        bot, guild, channel, panel = self.fixtures()
        channel.fetch_message.side_effect = discord.NotFound(SimpleNamespace(status=404, reason='Not Found'), 'Gone')
        private = await checks.panel_audit(bot, guild, [{**panel, 'audit_unavailable': 'Private ephemeral panel'}])
        channel.fetch_message.assert_not_awaited()
        public = await checks.panel_audit(bot, guild, [panel])
        self.assertEqual(private[0]['status'], 'not_executed')
        self.assertEqual(public[0]['status'], 'fail')

    def test_reference_metadata_preserves_history_and_identifies_private_panels(self):
        from database.runtime import native_connect
        with native_connect(':memory:') as db:
            db.execute('CREATE TABLE custom_command_panels(guild_id INTEGER,channel_id INTEGER,message_id INTEGER,private INTEGER)')
            db.execute('INSERT INTO custom_command_panels VALUES(2,20,30,1)')
            db.execute('CREATE TABLE Giveaway(guild_id INTEGER,channel_id INTEGER,message_id INTEGER,ended INTEGER)')
            db.execute('INSERT INTO Giveaway VALUES(2,20,31,1)')
            panels = checks.panel_references(db, 'fixture.db', 2)
            self.assertEqual(len(panels), 2)
            self.assertTrue(all(p.get('audit_unavailable') for p in panels))
            self.assertEqual(db.execute('SELECT COUNT(*) FROM Giveaway').fetchone()[0], 1)


if __name__ == '__main__':
    unittest.main()
