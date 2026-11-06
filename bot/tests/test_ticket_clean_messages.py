"""Exercise real delete/permission/delivery flow and V2 wire output, no live Discord."""
import asyncio
import test_absences as package_fixture
import test_ticket_action_dispatch as fixtures
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock,patch
import discord


class CleanTicketMessages(unittest.IsolatedAsyncioTestCase):
    asyncTearDown=fixtures.TicketDispatchTests.asyncTearDown
    interaction=fixtures.TicketDispatchTests.interaction

    async def asyncSetUp(self):
        await fixtures.TicketDispatchTests.asyncSetUp(self)
        self.db.execute("UPDATE open_tickets SET closed_at='2026-11-06'")
        self.channel.name='ticket-demo';self.channel.delete=AsyncMock()
        self.creator.send=AsyncMock()
        self.cog.bot.fetch_user=AsyncMock(return_value=self.creator)
        self.save=self.enterContext(patch.object(self.module,'save_ticket_transcript',AsyncMock(return_value='https://cloudtix.vercel.app/Tickets/Transkript/123')))
        self.log_channel=NS(send=AsyncMock())
        self.enterContext(patch.object(self.module,'get_or_create_log_channel',AsyncMock(return_value=self.log_channel)))
        self.enterContext(patch.object(self.module.asyncio,'sleep',AsyncMock()))

    def choice(self):
        view=self.module.ClosedTicketActionsView(self.cog,123,1)
        return self.module.DeleteTicketTranscriptChoice(view,77,guild_id=42)

    def deletion_interaction(self):
        inter=self.interaction('delete-confirm')
        inter.user.send=AsyncMock()
        inter.edit_original_response=AsyncMock();inter.delete_original_response=AsyncMock()
        inter.followup.edit_message=AsyncMock()
        inter.response.type=None
        inter.response.edit_message=AsyncMock()
        async def edit(**kwargs):
            await inter.response.defer()
            inter.response.messages.append(((),kwargs))
        inter.response.edit_message.side_effect=edit
        return inter

    def final(self,inter):
        return str(inter.edit_original_response.call_args.kwargs['view'].to_components())

    def assert_one_v2_response(self,inter):
        inter.followup.send.assert_not_awaited()
        inter.response.edit_message.assert_awaited_once()
        for call in inter.edit_original_response.call_args_list:
            self.assertFalse(call.args)
            self.assertNotIn('content',call.kwargs)
            view=call.kwargs['view']
            self.assertIsInstance(view,discord.ui.LayoutView)
            for item in view.to_components():
                if item['type']==17:self.assertEqual(item['accent_color'],0x737373)

    async def test_no_transcript_choice_has_no_save_no_dm_and_one_updated_card(self):
        inter=self.deletion_interaction();await self.choice()._finish(inter,False)
        self.save.assert_not_awaited();inter.user.send.assert_not_awaited();self.creator.send.assert_not_awaited()
        self.assertIn('No transcript created.',self.final(inter));self.assertNotIn('Transcript saved.',self.final(inter))
        self.channel.delete.assert_awaited_once();self.assert_one_v2_response(inter)

    async def test_no_dm_choice_preserves_enabled_server_archive(self):
        self.db.execute('UPDATE guild_configs SET always_transcript=1')
        inter=self.deletion_interaction();await self.choice()._finish(inter,False)
        self.save.assert_awaited_once();self.log_channel.send.assert_awaited_once()
        inter.user.send.assert_not_awaited();self.creator.send.assert_not_awaited()
        self.assertIn('No transcript DM sent.',self.final(inter));self.assertIn('Server archive delivered.',self.final(inter))
        self.assert_one_v2_response(inter)

    async def test_transcript_dms_are_v2_gray_private_and_guild_bound(self):
        inter=self.deletion_interaction();await self.choice()._finish(inter,True)
        for send in (inter.user.send,self.creator.send):
            send.assert_awaited_once();view=send.call_args.kwargs['view']
            self.assertEqual(view._cloudtix_guild_id,42)
            self.assertEqual(view.to_components()[0]['accent_color'],0x737373)
            link=next(i for i in view.walk_children() if isinstance(i,discord.ui.Button))
            self.assertTrue(link.url.endswith('/123'))
        self.assertIn('DMs delivered: 2/2.',self.final(inter));self.assert_one_v2_response(inter)

    async def test_blocked_dms_keep_transcript_link_in_single_result(self):
        inter=self.deletion_interaction()
        error=discord.Forbidden(NS(status=403,reason='Forbidden'),'DM blocked')
        inter.user.send.side_effect=error;self.creator.send.side_effect=error
        await self.choice()._finish(inter,True)
        self.assertIn('DMs delivered: 0/2.',self.final(inter))
        self.assertIn('https://cloudtix.vercel.app/Tickets/Transkript/123',self.final(inter))
        self.channel.delete.assert_awaited_once();self.assert_one_v2_response(inter)

    async def test_transcript_save_failure_preserves_channel_and_updates_same_card(self):
        self.save.side_effect=RuntimeError('synthetic provider detail must not be exposed')
        inter=self.deletion_interaction();await self.choice()._finish(inter,True)
        self.channel.delete.assert_not_awaited()
        self.assertIn('Transcript not saved',self.final(inter))
        self.assertNotIn('synthetic provider detail',self.final(inter));self.assert_one_v2_response(inter)

    async def test_missing_dashboard_link_preserves_channel(self):
        self.save.return_value=''
        inter=self.deletion_interaction();await self.choice()._finish(inter,True)
        self.channel.delete.assert_not_awaited();self.assertIn('dashboard URL is missing',self.final(inter))
        self.assert_one_v2_response(inter)

    async def test_delete_failure_keeps_database_and_updates_same_card(self):
        self.channel.delete.side_effect=discord.Forbidden(NS(status=403,reason='Forbidden'),'No permission')
        inter=self.deletion_interaction();await self.choice()._finish(inter,False)
        self.assertIsNotNone(self.db.fetchone('SELECT * FROM open_tickets'))
        self.assertIn('Deletion failed',self.final(inter));self.assert_one_v2_response(inter)

    async def test_slow_permission_ack_edits_original_choice_and_removes_spinner(self):
        inter=self.deletion_interaction();inter.response.done=True
        inter.response.type=discord.InteractionResponseType.deferred_channel_message
        await self.choice()._finish(inter,False)
        inter.followup.send.assert_not_awaited();inter.response.edit_message.assert_not_awaited()
        self.assertEqual(inter.followup.edit_message.await_count,2)
        self.assertTrue(all(c.args[0]==inter.message.id for c in inter.followup.edit_message.call_args_list))
        inter.delete_original_response.assert_awaited_once();self.channel.delete.assert_awaited_once()

    async def test_two_confirmations_cannot_delete_or_send_transcripts_twice(self):
        entered,release=asyncio.Event(),asyncio.Event()
        async def wait_delete(inter,send_dms):entered.set();await release.wait()
        first,second=self.choice(),self.choice()
        first.closed_view.delete_ticket=AsyncMock(side_effect=wait_delete)
        second.closed_view.delete_ticket=AsyncMock()
        task=asyncio.create_task(first._finish(self.deletion_interaction(),True))
        await asyncio.wait_for(entered.wait(),2)
        inter=self.deletion_interaction();await second._finish(inter,True)
        second.closed_view.delete_ticket.assert_not_awaited()
        self.assertIn('Deletion already scheduled',self.final(inter))
        release.set();await task

    async def test_repeated_click_uses_existing_finished_guard(self):
        choice=self.choice();inter=self.deletion_interaction()
        await choice._finish(inter,False)
        await choice._finish(self.deletion_interaction(),True)
        self.channel.delete.assert_awaited_once();self.save.assert_not_awaited()

    async def test_legacy_plain_notice_becomes_a_single_components_v2_card(self):
        from utils.ticket_interactions import reply
        inter=self.deletion_interaction()
        await reply(inter,'The ticket is already locked.',ephemeral=True)
        args,kwargs=inter.response.messages[0]
        self.assertEqual(args,());self.assertIn('already locked',str(kwargs['view'].to_components()))

    async def test_closed_card_retains_real_buttons_and_no_red_default(self):
        ticket=self.db.fetchone('SELECT * FROM open_tickets')
        from utils.ticket_cards import closed_card
        view=closed_card(42,ticket,self.deletion_interaction().user,'Support',self.module.ClosedTicketActionsView(self.cog,123,1))
        self.assertEqual(view.to_components()[0]['accent_color'],0x737373)
        self.assertEqual({i.custom_id for i in view.walk_children() if isinstance(i,discord.ui.Button)},{'c_reopen','c_delete'})


