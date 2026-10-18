"""Real SQLite state and discord.py V2 dispatch; no real Discord operations."""
import asyncio
import json
import os
from pathlib import Path
import sys
import time
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'


class Response:
    def __init__(self):
        self.done = False
        self.messages = []
        self.forms = []
        self.ack = asyncio.Event()
    def is_done(self):
        return self.done
    async def defer(self, **kwargs):
        if self.done: raise AssertionError('Duplicate interaction acknowledgement')
        self.done = True
        self.ack.set()
    async def send_message(self, *args, **kwargs):
        await self.defer()
        self.messages.append((args, kwargs))
    async def send_modal(self, form):
        await self.defer()
        self.forms.append(form)


class TicketDispatchTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        from cogs.commands import ticket
        self.module = ticket
        self.db = ticket.TicketDatabase(':memory:')
        self.db.execute("CREATE TABLE ticket_panels(panel_id INTEGER PRIMARY KEY,guild_id INTEGER,staff_roles TEXT)")
        self.db.execute("INSERT INTO guild_configs(guild_id,staff_roles) VALUES(42,'12')")
        self.db.execute("INSERT INTO ticket_categories(category_id,guild_id,name,notified_roles,discord_category_id) VALUES(1,42,'Support','13',8)")
        self.db.execute("INSERT INTO open_tickets VALUES(123,1,42,99,1,'2026-10-18T12:00:00',NULL,NULL,0,0,NULL)")
        self.db.execute("INSERT INTO user_ticket_counts VALUES(42,99,1)")
        self.db.execute("INSERT INTO ticket_workflow(channel_id,last_activity,priority) VALUES(123,0,'normal')")
        self.cog = ticket.TicketCog.__new__(ticket.TicketCog)
        self.cog.db, self.cog._action_locks = self.db, {}
        self.cog.forget_opening_ai = Mock()
        self.creator = SimpleNamespace(id=99, mention='<@99>')
        self.guild = SimpleNamespace(id=42, name='Test', get_channel=lambda _: self.channel,
            get_member=lambda uid: self.creator if uid==99 else None, get_role=lambda _: None)
        self.channel = SimpleNamespace(id=123, guild=self.guild, mention='<#123>', edit=AsyncMock(),
            send=AsyncMock(), set_permissions=AsyncMock())
        self.cog.bot = SimpleNamespace(get_guild=lambda _: self.guild)
        self.patches = [patch.object(ticket, 'log_ticket_action', new=AsyncMock()),
            patch.object(ticket, 'get_or_create_closed_category', new=AsyncMock(return_value=None)),
            patch.object(ticket, 'disable_message', new=AsyncMock()),
            patch.object(ticket.ticket_notify, 'forget', new=AsyncMock()),
            patch.object(ticket.ticket_notify, 'register_ticket', new=AsyncMock())]
        for item in self.patches: item.start()

    async def asyncTearDown(self):
        for item in reversed(self.patches): item.stop()
        self.db.close()

    def interaction(self, cid, user=77, staff=True):
        return SimpleNamespace(type=__import__('discord').InteractionType.component,
            guild=self.guild, guild_id=42, channel=self.channel, channel_id=123,
            user=SimpleNamespace(id=user, guild=self.guild, mention=f'<@{user}>', guild_permissions=SimpleNamespace(administrator=False),
                roles=[SimpleNamespace(id=12)] if staff else []),
            data={'custom_id':cid, 'component_type':2}, extras={}, response=Response(),
            followup=SimpleNamespace(send=AsyncMock()), message=SimpleNamespace(id=456, edit=AsyncMock()))

    async def dispatch(self, cid, *, modern=True, inter=None):
        inter = inter or self.interaction(cid)
        if modern:
            from utils.panels import from_embed
            import discord
            kind = self.module.ClosedTicketActionsView if cid.startswith('c_') else self.module.TicketActionsView
            view = kind(self.cog, 123, 1)
            panel = from_embed(discord.Embed(title='Ticket'), view)
            item = next(item for item in panel.walk_children() if getattr(item,'custom_id',None)==cid)
            panel.on_error = AsyncMock(side_effect=AssertionError('V2 dispatch failed'))
            await panel._scheduled_task(item, inter)
            panel.on_error.assert_not_awaited()
        else:
            await self.cog.on_interaction(inter)
        return inter

    async def test_new_v2_claim_checks_permission_only_once(self):
        from utils import ticket_interactions
        with patch.object(ticket_interactions, 'read_state', wraps=ticket_interactions.read_state) as read:
            inter = await self.dispatch('t_claim')
        self.assertEqual(read.call_count, 1)
        self.assertTrue(inter.response.is_done())
        self.assertEqual(self.db.fetchone('SELECT claimed_by_id FROM open_tickets')[0], 77)

    async def test_prefix_ticket_commands_execute_same_actions_without_missing_dispatcher(self):
        member = self.interaction('command').user
        ctx = SimpleNamespace(guild=self.guild, channel=self.channel, author=member, interaction=None, send=AsyncMock())
        await self.module.TicketCog.claim.callback(self.cog,ctx)
        self.assertEqual(self.db.fetchone('SELECT claimed_by_id FROM open_tickets')[0],77)
        await self.module.TicketCog.lock.callback(self.cog,ctx)
        self.assertTrue(self.db.fetchone('SELECT is_locked FROM open_tickets')[0])
        await self.module.TicketCog.unlock.callback(self.cog,ctx)
        self.assertFalse(self.db.fetchone('SELECT is_locked FROM open_tickets')[0])
        await self.module.TicketCog.close.callback(self.cog,ctx)
        self.assertIsNotNone(self.db.fetchone('SELECT closed_at FROM open_tickets')[0])
        ctx.send.assert_awaited()

    async def test_slash_ticket_command_uses_real_interaction_and_permissions(self):
        interaction = self.interaction('')
        interaction.data = {'name':'ticket'}
        ctx = SimpleNamespace(interaction=interaction)
        await self.module.TicketCog.claim.callback(self.cog,ctx)
        self.assertTrue(interaction.response.is_done())
        self.assertEqual(self.db.fetchone('SELECT claimed_by_id FROM open_tickets')[0],77)

    async def test_old_and_new_controls_complete_close_reopen_cycle(self):
        for modern in (False, True):
            with self.subTest(modern=modern):
                await self.dispatch('t_claim', modern=modern)
                await self.dispatch('t_unclaim', modern=modern)
                self.assertFalse(self.db.fetchone('SELECT is_claimed FROM open_tickets')[0])
                await self.dispatch('t_request', modern=modern)
                inter = self.interaction('t_confirm', user=99, staff=False)
                await self.dispatch('t_confirm', modern=False, inter=inter)
                self.assertIsNone(self.db.fetchone('SELECT close_requested_by FROM ticket_workflow')[0])
                await self.dispatch('t_request', modern=modern)
                await self.dispatch('t_cancel', modern=False)
                await self.dispatch('t_lock', modern=False)
                self.assertTrue(self.db.fetchone('SELECT is_locked FROM open_tickets')[0])
                await self.dispatch('t_unlock', modern=False)
                self.assertFalse(self.db.fetchone('SELECT is_locked FROM open_tickets')[0])
                await self.dispatch('t_tools', modern=modern)
                await self.dispatch('t_close', modern=modern)
                self.assertIsNotNone(self.db.fetchone('SELECT closed_at FROM open_tickets')[0])
                await self.dispatch('c_delete', modern=modern)
                reopened = await self.dispatch('c_reopen', modern=modern)
                self.assertIsNone(self.db.fetchone('SELECT closed_at FROM open_tickets')[0])
                reopened.followup.send.assert_awaited()
                self.assertEqual(self.db.fetchone('SELECT ticket_count FROM user_ticket_counts')[0], 1)

    async def test_foreign_member_and_wrong_channel_cannot_modify_ticket(self):
        for modern in (False, True):
            inter = self.interaction('t_claim', user=55, staff=False)
            await self.dispatch('t_claim', modern=modern, inter=inter)
            self.assertTrue(inter.response.messages)
            self.assertFalse(self.db.fetchone('SELECT is_claimed FROM open_tickets')[0])
        inter = self.interaction('t_claim')
        inter.channel_id = 999
        await self.dispatch('t_claim', inter=inter)
        self.assertFalse(self.db.fetchone('SELECT is_claimed FROM open_tickets')[0])

    async def test_slow_permission_snapshot_acknowledges_then_completes_action(self):
        from utils import ticket_interactions
        read = ticket_interactions.read_state
        def slow(*args):
            time.sleep(1.2)
            return read(*args)
        inter = self.interaction('t_claim')
        with patch.object(ticket_interactions, 'read_state', side_effect=slow):
            task = asyncio.create_task(self.dispatch('t_claim', inter=inter))
            await asyncio.wait_for(inter.response.ack.wait(), 1.15)
            await task
        self.assertEqual(self.db.fetchone('SELECT claimed_by_id FROM open_tickets')[0],77)
        inter.followup.send.assert_awaited()

    async def test_slow_closing_form_uses_fresh_button_and_rechecks_on_submit(self):
        from utils import ticket_interactions
        self.db.execute("INSERT INTO ticket_preferences VALUES(42,'category',1,?)", (json.dumps({'closing_questions':[{'label':'Reason', 'type':'short'}]}),))
        read = ticket_interactions.read_state
        def slow(*args):
            time.sleep(1.2)
            return read(*args)
        with patch.object(ticket_interactions,'read_state',side_effect=slow):
            inter = await self.dispatch('t_close')
        self.assertFalse(inter.response.forms)
        panel = inter.followup.send.call_args.kwargs['view']
        button = next(item for item in panel.walk_children() if isinstance(item,__import__('discord').ui.Button))
        fresh = self.interaction('form')
        await button.callback(fresh)
        self.assertEqual(len(fresh.response.forms),1)
        self.assertIsNone(self.db.fetchone('SELECT closed_at FROM open_tickets')[0])
        form = fresh.response.forms[0]
        form.inputs[0][1]._value = 'Resolved'
        await form.on_submit(self.interaction('submit'))
        self.assertIsNotNone(self.db.fetchone('SELECT closed_at FROM open_tickets')[0])

    async def test_delete_confirmation_rechecks_staff_after_permissions_changed(self):
        self.db.execute("UPDATE open_tickets SET closed_at='2026-10-18'")
        closed = self.module.ClosedTicketActionsView(self.cog,123,1)
        closed.delete_ticket = AsyncMock()
        choice = self.module.DeleteTicketTranscriptChoice(closed,77)
        inter = self.interaction('confirm', staff=False)
        await choice._finish(inter, False)
        closed.delete_ticket.assert_not_awaited()
        self.assertFalse(choice.finished)

    async def test_slow_action_after_permission_check_gets_early_acknowledgement(self):
        from cogs.commands import ticket_workflow
        async def slow(*args):
            await asyncio.sleep(1.2)
            return True
        inter = self.interaction('t_claim')
        with patch.object(ticket_workflow,'claim',side_effect=slow):
            task = asyncio.create_task(self.dispatch('t_claim',inter=inter))
            await asyncio.wait_for(inter.response.ack.wait(),1.15)
            await task
        inter.followup.send.assert_awaited_once()

    async def test_priority_saved_reply_and_participant_controls_work(self):
        from cogs.commands.ticket_workflow import ToolsView
        self.db.execute("INSERT INTO ticket_preferences VALUES(42,'category',1,?)", (json.dumps({'allow_participants':True,'snippets':[{'name':'Hello','text':'How can we help?'}]}),))
        view = ToolsView(self.cog,123,1,settings=self.cog.preferences(42,1))
        priority = self.interaction('ticket_tool_priority')
        priority.data['values'] = ['urgent']
        await view.priority(priority)
        self.assertEqual(self.db.fetchone('SELECT priority FROM ticket_workflow')[0],'urgent')
        old = self.interaction('ticket_tool_priority')
        old.data['values'] = ['high']
        await self.cog.on_interaction(old)
        self.assertEqual(self.db.fetchone('SELECT priority FROM ticket_workflow')[0],'high')
        snippet = self.interaction('ticket_tool_snippet')
        snippet.data['values'] = ['0']
        await view.snippet(snippet)
        snippet.followup.send.assert_awaited_once()
        participant = self.interaction('ticket_tool_participant',user=99,staff=False)
        participant.data['values'] = ['99']
        await view.participant(participant)
        self.channel.set_permissions.assert_awaited()

    async def test_disabled_module_keeps_registered_buttons_inactive(self):
        from utils import guild_modules
        with patch.object(guild_modules,'is_enabled',return_value=False):
            await self.dispatch('t_claim')
        self.assertFalse(self.db.fetchone('SELECT is_claimed FROM open_tickets')[0])


if __name__ == '__main__':
    unittest.main()
