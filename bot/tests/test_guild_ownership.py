"""Real ownership store and HTTP routes; synthetic guilds and no Discord writes."""
import asyncio
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

sys.path[:0]=[str(Path(__file__).resolve().parent),str(Path(__file__).resolve().parents[1])]
import test_absences
import discord
import httpx
from fastapi import FastAPI
from utils import guild_owner as store, dashboard_roles, dashboard_access, guild_locale, nuke_guard
from api.routes import guild_access as routes
from api.dependencies import get_bot

GID=1558791919444697191
GLOBAL=1303627964734246944
OLD=100000000000000001
NEW=100000000000000002
OTHER=100000000000000003


class Member:
    def __init__(self,id,guild):
        self.id=id;self.guild=guild;self.bot=False;self.name=f'User-{id}'
        self.display_name=self.name;self.display_avatar=NS(url='https://cdn.discordapp.com/test.png')
        self.roles=[];self.guild_permissions=discord.Permissions.none();self.send=AsyncMock()
    def __str__(self):return self.name


class Ownership(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        db=str(Path(self.temp.name)/'access.db')
        self.enterContext(patch.object(store,'DB_PATH',db));self.enterContext(patch.object(routes,'DB_PATH',db))
        self.enterContext(patch.object(store,'_records',{}))
        self.enterContext(patch.object(dashboard_roles,'configured_owner_ids',return_value={str(GLOBAL)}))
        self.enterContext(patch.object(dashboard_access,'load',AsyncMock()))
        self.banned=self.enterContext(patch.object(dashboard_access,'is_banned',return_value=False))
        self.enterContext(patch.dict(guild_locale._languages,{GID:'de'}))
        store.initialize()
        self.guild=NS(id=GID,name='Synthetic server',owner_id=OLD,member_count=3,icon=None)
        self.members={id:Member(id,self.guild) for id in (OLD,NEW,OTHER)}
        self.guild.get_member=lambda id:self.members.get(id)
        async def fetch(id):
            if id not in self.members:raise discord.NotFound(NS(status=404,reason='Not Found'),{'code':10007,'message':'Unknown Member'})
            return self.members[id]
        self.guild.fetch_member=AsyncMock(side_effect=fetch)
        self.bot=NS(get_guild=lambda id:self.guild if id==GID else None,
                    get_user=lambda id:self.members.get(id),fetch_user=AsyncMock(),guilds=[self.guild])
        self.claim=None
        app=FastAPI()
        @app.middleware('http')
        async def trusted_fixture(request,call_next):
            # Session context supplied by the test server, never by HTTP headers.
            if self.claim is not None:request.state.trusted_actor=dict(self.claim)
            return await call_next(request)
        app.include_router(routes.router,prefix='/guild-access')
        app.dependency_overrides[get_bot]=lambda:self.bot
        self.client=httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test')
        self.addAsyncCleanup(self.client.aclose)

    def owner(self,id=GLOBAL):self.claim={'service':'bff','actor':str(id)}
    async def transfer(self,id=NEW,version=0):
        return await self.client.post(f'/guild-access/{GID}/ownership',json={'user_id':str(id),'expected_version':version})

    async def test_unsigned_admin_actual_owner_and_assigned_owner_cannot_transfer(self):
        for uid in (GLOBAL,OLD,NEW,OTHER):
            response=await self.client.get(f'/guild-access/{GID}/ownership',headers={'x-firewall-actor':str(uid)})
            self.assertEqual(response.status_code,403)
        for uid in (OLD,NEW,OTHER):
            self.owner(uid)
            self.assertEqual((await self.transfer()).status_code,403)
        self.assertEqual(store.owner_id(self.guild),OLD)

    async def test_owner_transfer_persists_grants_access_and_sends_scoped_dm(self):
        self.owner()
        before=(await self.client.get(f'/guild-access/{GID}/ownership')).json()
        self.assertEqual(before['owner']['id'],str(OLD))
        response=await self.transfer();self.assertEqual(response.status_code,200,response.text)
        state=response.json();self.assertEqual(state['owner']['id'],str(NEW));self.assertTrue(state['dm_sent'])
        self.assertEqual(state['discord_owner']['id'],str(OLD));self.assertEqual(state['version'],1)
        self.assertEqual(self.guild.owner_id,OLD,'Discord ownership must not be mutated')
        self.members[NEW].send.assert_awaited_once();self.members[OLD].send.assert_not_awaited()
        view=self.members[NEW].send.call_args.kwargs['view']
        self.assertEqual(view._cloudtix_guild_id,GID)
        self.assertIn('CloudTIX-Inhaber',str(view.to_components()))
        self.assertEqual(self.members[NEW].send.call_args.kwargs['allowed_mentions'].to_dict()['parse'],[])
        store._records.clear();store.initialize();self.assertEqual(store.owner_id(self.guild),NEW)
        granted=(await self.client.get(f'/guild-access/{GID}/check/{NEW}')).json()
        self.assertEqual(granted,{'allowed':True,'source':'cloudtix_owner'})
        listing=(await self.client.get(f'/guild-access/user/{NEW}/guilds')).json()['guilds']
        self.assertEqual(listing[0]['source'],'cloudtix_owner')
        self.assertTrue(nuke_guard.is_exempt(self.guild,self.members[NEW]))
        self.assertFalse(nuke_guard.is_exempt(self.guild,self.members[OTHER]))
        with store.connection() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM guild_ownership_audit').fetchone()[0],1)

    async def test_old_assignment_is_revoked_and_stale_version_cannot_overwrite(self):
        self.owner();await self.transfer()
        self.assertEqual((await self.transfer(OTHER,0)).status_code,409)
        self.assertEqual((await self.transfer(OTHER,1)).status_code,200)
        self.assertEqual(store.owner_id(self.guild),OTHER)
        self.assertFalse(store.is_assigned(self.guild,NEW))
        self.assertEqual((await self.client.get(f'/guild-access/{GID}/check/{NEW}')).json()['allowed'],False)

    async def test_closed_dm_reports_saved_assignment_and_retry_does_not_duplicate(self):
        self.owner()
        self.members[NEW].send.side_effect=discord.Forbidden(NS(status=403,reason='Forbidden'),'DM closed')
        first=(await self.transfer()).json()
        self.assertFalse(first['dm_sent']);self.assertEqual(store.owner_id(self.guild),NEW)
        again=(await self.transfer(NEW,1)).json()
        self.assertFalse(again['changed']);self.assertIsNone(again['dm_sent'])
        self.members[NEW].send.assert_awaited_once()

    async def test_nonmember_bot_banned_and_invalid_id_do_not_gain_access(self):
        self.owner()
        self.assertEqual((await self.transfer(999999999999999999)).status_code,400)
        self.members[NEW].bot=True;self.assertEqual((await self.transfer()).status_code,400)
        self.members[NEW].bot=False;self.banned.return_value=True
        self.assertEqual((await self.transfer()).status_code,400)
        self.banned.return_value=False;self.assertEqual((await self.transfer(123)).status_code,400)
        self.assertEqual(store.owner_id(self.guild),OLD)

    async def test_departure_revokes_grant_and_routes_notice_to_discord_owner(self):
        self.owner();await self.transfer()
        departed=self.members.pop(NEW)
        await store.member_left(departed)
        self.assertEqual(store.owner_id(self.guild),OLD)
        self.assertIs(await store.recipient(self.bot,self.guild),self.members[OLD])
        self.guild.owner_id=OTHER
        self.assertEqual(store.owner_id(self.guild),OTHER)
        self.assertFalse(store.is_assigned(self.guild,OLD))

    async def test_owner_notifications_redirect_but_personal_dm_remains_personal(self):
        self.owner();await self.transfer()
        recipient=await store.recipient(self.bot,self.guild)
        self.assertIs(recipient,self.members[NEW])
        self.members[NEW].send.reset_mock()
        from utils.panels import Panel
        view=Panel('Alert','Synthetic')
        await store.send_notification(recipient,self.guild,view=view)
        self.members[NEW].send.assert_awaited_once();self.members[OLD].send.assert_not_awaited()
        self.assertEqual(view._cloudtix_guild_id,GID)
        await self.members[OLD].send('Personal ticket transcript')
        self.members[OLD].send.assert_awaited_once()

    async def test_real_antinuke_report_notifies_assigned_owner(self):
        from utils import nuke_alert
        from test_nuke_alert import FakeGuild, FakeBot, FakeMember
        guild = FakeGuild()
        new_owner = FakeMember(NEW, 'Assigned owner')
        guild.get_member = lambda uid: new_owner if uid == NEW else guild.owner
        bot = FakeBot(guild)
        store.assign(guild.id, guild.owner_id, NEW, str(GLOBAL), 0)
        with patch.object(nuke_alert, 'DB_PATH', str(Path(self.temp.name)/'anti.db')):
            nuke_alert._last_dm.pop(guild.id,None)
            await nuke_alert.report(bot,guild,'channel_delete',nuke_alert.OUTCOME_STOPPED,
                                    executor=FakeMember(50,'Synthetic attacker'),banned=True)
        self.assertEqual(len(new_owner.dms),1)
        self.assertEqual(len(guild.owner.dms),0)
        self.assertEqual(new_owner.dms[0]._cloudtix_guild_id,guild.id)

    async def test_existing_custom_bot_server_grant_can_be_managed_without_minting_entitlements(self):
        from api.routes import custom_bots
        from fastapi import HTTPException
        request=NS(headers={'x-firewall-actor':str(NEW)})
        self.owner();await self.transfer()
        bot=NS(_connection=NS(_get_guild=lambda gid:self.guild if gid==GID else None))
        self.assertEqual(await custom_bots._manager(request,str(GID),bot),str(NEW))
        with self.assertRaises(HTTPException):
            await custom_bots._manager(request,str(GID+1),bot)
        with patch.object(custom_bots.store,'get',return_value=None),self.assertRaises(HTTPException):
            custom_bots._granted(str(GID))
        with self.assertRaises(HTTPException):
            custom_bots._admin(request)

    async def test_concurrent_changes_have_one_winner(self):
        async def assign(uid):
            try:
                return await asyncio.to_thread(store.assign,GID,OLD,uid,str(GLOBAL),0)
            except store.StaleOwnership:
                return False
        results=await asyncio.gather(assign(NEW),assign(OTHER))
        self.assertEqual(results.count(True),1)
        store.initialize()
        self.assertIn(store.owner_id(self.guild),(NEW,OTHER))
        self.assertEqual(store.record(GID)['version'],1)

    async def test_ownership_privileges_are_not_portable_config_or_public_templates(self):
        from api.config_transfer import PRIVILEGED_TABLES
        from utils.template_scan import NEVER_EXPORT
        self.assertTrue({'guild_ownership','guild_ownership_audit'} <= PRIVILEGED_TABLES)
        self.assertTrue({'guild_ownership','guild_ownership_audit'} <= NEVER_EXPORT)
        from api import config_transfer as config
        self.owner();await self.transfer()
        payload={'schema_version':1,'databases':{'access.db':{
            'guild_ownership':[{'guild_id':GID,'user_id':OTHER,'version':99,'actor':'forged','updated_at':1}],
            'guild_ownership_audit':[{'guild_id':GID,'user_id':OTHER,'actor':'forged'}],
        }}}
        with patch.object(config,'db_path_from_key',return_value=store.DB_PATH):
            for restore in (config.import_guild,config.import_everything):
                result=await restore(GID,payload) if restore is config.import_guild else await restore(payload)
                self.assertEqual(result['rows_written'],0)
                self.assertEqual(len(result['skipped']),2)
        store.initialize()
        self.assertEqual(store.owner_id(self.guild),NEW)



if __name__=='__main__':unittest.main()
