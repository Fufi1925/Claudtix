"""Prove acknowledgement precedes storage and every validation response is valid."""
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

sys.path[:0]=[str(Path(__file__).resolve().parent),str(Path(__file__).resolve().parents[1])]
import test_absences
import discord
from cogs.commands.team_update import TeamUpdate
from utils import team_update_store as store, team_update as service


class TeamAcknowledgement(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.order=[];self.done=False
        async def defer(**kwargs):
            self.assertFalse(self.done,'double acknowledgement')
            self.done=True;self.order.append('ack')
            self.assertTrue(kwargs['ephemeral'])
        async def settings(gid):
            self.assertTrue(self.done,'database work must follow acknowledgement')
            self.order.append('settings');return self.settings
        async def templates(gid):
            self.assertTrue(self.done);self.order.append('templates');return {}
        self.settings={'enabled':True}
        self.interaction=NS(guild=NS(id=42,owner_id=999),guild_id=42,user=NS(id=10),channel=NS(id=30),
            response=NS(is_done=lambda:self.done,defer=AsyncMock(side_effect=defer),send_message=AsyncMock()),
            edit_original_response=AsyncMock(),followup=NS(send=AsyncMock()))
        self.cog=TeamUpdate(NS())
        self.enterContext(patch.object(store,'get_settings',AsyncMock(side_effect=settings)))
        self.enterContext(patch.object(store,'get_templates',AsyncMock(side_effect=templates)))
        self.allowed=self.enterContext(patch.object(store,'may_use',return_value=True))
        self.channel=self.enterContext(patch.object(store,'may_run_here',return_value=True))
        self.hierarchy=self.enterContext(patch.object(self.cog,'_check_hierarchy',return_value=''))
        self.roles=self.enterContext(patch.object(service,'team_roles_of',return_value=[NS(id=20)]))
        self.blocked=self.enterContext(patch.object(service,'_blocked',return_value=''))
        self.run=self.enterContext(patch.object(service,'run_action',AsyncMock(return_value=NS())))
        self.finish=self.enterContext(patch.object(self.cog,'_finish',AsyncMock()))

    async def test_teamkick_acknowledges_before_queries_and_missing_roles_edit_original(self):
        self.roles.return_value=[]
        await self.cog.teamkick.callback(self.cog,self.interaction,NS(id=100,display_name='Synthetic'))
        self.assertEqual(self.order,['ack','settings','templates'])
        self.interaction.response.defer.assert_awaited_once()
        self.interaction.response.send_message.assert_not_awaited()
        self.interaction.edit_original_response.assert_awaited_once()
        self.run.assert_not_awaited()

    async def test_disabled_module_edits_acknowledged_response(self):
        self.settings['enabled']=False
        self.assertIsNone(await self.cog._prepare(self.interaction,''))
        self.assertEqual(self.order,['ack','settings'])
        self.interaction.edit_original_response.assert_awaited_once()
        self.interaction.response.send_message.assert_not_awaited()

    async def test_permission_and_required_reason_paths_do_not_double_respond(self):
        for kind in ('permission','channel','reason'):
            self.done=False;self.order.clear();self.interaction.edit_original_response.reset_mock()
            self.allowed.return_value=kind!='permission'
            self.channel.return_value=kind!='channel'
            self.settings.update(require_reason=kind=='reason',command_channel_id='30')
            self.assertIsNone(await self.cog._prepare(self.interaction,''))
            self.interaction.edit_original_response.assert_awaited_once()
            self.interaction.response.send_message.assert_not_awaited()

    async def test_all_five_commands_acknowledge_once_before_work(self):
        user=NS(id=100,display_name='Synthetic');role=NS(id=20)
        for name,args in [('uprank',[user,role]),('downrank',[user,role]),('teamkick',[user]),('teamwarn',[user]),('teamanfang',[user,role])]:
            self.done=False;self.order.clear();self.interaction.response.defer.reset_mock()
            self.run.reset_mock();self.finish.reset_mock()
            await getattr(self.cog,name).callback(self.cog,self.interaction,*args)
            self.interaction.response.defer.assert_awaited_once()
            self.assertEqual(self.order[0],'ack',name)
            self.run.assert_awaited_once();self.finish.assert_awaited_once()

    async def test_hierarchy_rejection_does_not_execute_team_action(self):
        self.hierarchy.return_value='Synthetic hierarchy refusal'
        await self.cog.teamkick.callback(self.cog,self.interaction,NS(id=100))
        self.run.assert_not_awaited();self.interaction.edit_original_response.assert_awaited_once()

    async def test_already_expired_interaction_does_not_query_storage_or_act(self):
        self.interaction.response.defer.side_effect=discord.NotFound(NS(status=404,reason='Not Found'),{'code':10062,'message':'Unknown interaction'})
        self.assertIsNone(await self.cog._prepare(self.interaction,''))
        store.get_settings.assert_not_awaited();self.run.assert_not_awaited()


if __name__=='__main__':unittest.main()
