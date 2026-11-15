"""Real SQLite/API/listeners; fake Discord events, no bans or live messages."""
import asyncio
from datetime import datetime, timedelta, timezone
import importlib
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

sys.path[:0]=[str(Path(__file__).resolve().parent),str(Path(__file__).resolve().parents[1])]
import test_absences
import aiosqlite
import discord
import httpx
from fastapi import FastAPI
from api.dependencies import get_bot
from api.routes import antinuke as routes
from utils import nuke_thresholds as limits, nuke_guard

GID=1558791919444697191
ACTOR=100000000000000001

class RollingCounter(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.object(limits,'_buckets',limits.OrderedDict()))
        self.rule={**limits.DEFAULTS,'advanced':True,'revision':1}
        self.now=10.0
        self.enterContext(patch.object(limits.time,'monotonic',lambda:self.now))
    def hit(self,id=1,actor=ACTOR,action='ban',guild=GID,settings=None,**kwargs):
        return limits.reached(guild,action,actor,settings=settings or self.rule,event_id=id,**kwargs)
    def test_strict_default_and_n_plus_one(self):
        self.assertTrue(self.hit(settings=limits.DEFAULTS))
        self.assertFalse(self.hit(1));self.assertFalse(self.hit(2));self.assertTrue(self.hit(3))
        self.assertFalse(self.hit(3),'the same audit event must not punish twice')
        self.assertTrue(self.hit(4));self.assertFalse(self.hit(1),'older duplicate events are remembered after triggering')
    def test_users_guilds_and_actions_never_share_counts(self):
        self.assertFalse(self.hit(1));self.assertFalse(self.hit(2,actor=ACTOR+1))
        self.assertFalse(self.hit(3,action='kick'));self.assertFalse(self.hit(4,guild=GID+1))
        self.assertFalse(self.hit(5));self.assertTrue(self.hit(6))
    def test_real_rolling_window_and_exact_boundary(self):
        self.assertFalse(self.hit(1));self.now=30;self.assertFalse(self.hit(2))
        self.now=40;self.assertFalse(self.hit(3),'event at t=10 has expired')
        self.now=41;self.assertTrue(self.hit(4))
        self.now=72;self.assertFalse(self.hit(5))
    def test_delayed_events_use_the_action_time(self):
        rule={**self.rule,'window_seconds':1}
        event_time=datetime.now(timezone.utc)-timedelta(seconds=5)
        self.assertFalse(self.hit(1,settings=rule,created_at=event_time))
        self.assertFalse(self.hit(2,settings=rule,created_at=event_time+timedelta(milliseconds=100)))
        self.assertTrue(self.hit(3,settings=rule,created_at=event_time+timedelta(milliseconds=200)))

    def test_configuration_changes_reset_pending_counts(self):
        self.hit(1);self.hit(2)
        self.assertFalse(self.hit(3,settings={**self.rule,'revision':2}))
        self.assertTrue(self.hit(4,settings={**self.rule,'limit':0,'revision':3}))
    def test_old_audit_events_and_bounded_memory(self):
        self.assertFalse(self.hit(1,created_at=datetime.now(timezone.utc)-timedelta(seconds=31)))
        with patch.object(limits,'MAX_BUCKETS',2):
            for uid in range(5):self.hit(uid,actor=uid+100)
            self.assertEqual(len(limits._buckets),2)

# key, module, class, callback, existing enforcement routine
CASES=[
 ('ban','antiban','AntiBan','on_member_ban','ban_executor'),
 ('kick','antikick','AntiKick','on_member_remove','ban_executor'),
 ('prune','antiprune','AntiPrune','on_member_remove','ban_executor'),
 ('botadd','antibotadd','AntiBotAdd','on_member_join','take_action_and_kick_bot'),
 ('serverup','antiguild','AntiGuildUpdate','on_guild_update','ban_executor_and_revert_changes'),
 ('memup','anti_member_update','AntiMemberUpdate','on_member_update','take_action_and_revert'),
 ('chcr','antichcr','AntiChannelCreate','on_guild_channel_create','delete_channel_and_ban'),
 ('chdl','antichdl','AntiChannelDelete','on_guild_channel_delete','recreate_channel_and_ban'),
 ('chup','antichup','AntiChannelUpdate','on_guild_channel_update','revert_channel_update_and_ban'),
 ('rlcr','antirlcr','AntiRoleCreate','on_guild_role_create','ban_executor_and_delete_role'),
 ('rldl','antirldl','AntiRoleDelete','on_guild_role_delete','ban_executor_and_recreate_role'),
 ('rlup','antirlup','AntiRoleUpdate','on_guild_role_update','ban_executor_and_revert_role_update'),
 ('mngweb','antiwebhook','AntiWebhookUpdate','on_webhooks_update','ban_executor_and_delete_webhook'),
 ('mngweb','antiwebhookcr','AntiWebhookCreate','on_webhooks_update','ban_executor_and_delete_webhook'),
 ('mngweb','antiwebhookdl','AntiWebhookDelete','on_webhooks_update','ban_executor'),
 ('mngweb','antiIntegration','AntiIntegration','on_guild_integrations_update','ban_executor'),
 ('meneve','antieveryone','AntiEveryone','on_message','timeout_user'),
]

class LegacyAuditBudget(unittest.TestCase):
    def test_original_budget_cooldown_and_independent_guilds(self):
        clock=[datetime(2026,11,15)]
        fake_datetime=NS(now=lambda:clock[0])
        cog=NS(event_limits={},cooldowns={})
        with patch.object(limits,'datetime',fake_datetime):
            for _ in range(5):self.assertTrue(limits.audit_budget(cog,1,'ban',5,10,300))
            self.assertFalse(limits.audit_budget(cog,1,'ban',5,10,300))
            self.assertTrue(limits.audit_budget(cog,2,'ban',5,10,300))
            self.assertTrue(limits.audit_budget(cog,1,'kick',5,10,300))
            clock[0]+=timedelta(seconds=11)
            self.assertFalse(limits.audit_budget(cog,1,'ban',5,10,300))
            clock[0]+=timedelta(seconds=290)
            self.assertTrue(limits.audit_budget(cog,1,'ban',5,10,300))


class ThresholdIntegration(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        old=os.getcwd();self.addCleanup(os.chdir,old);os.chdir(self.temp.name)
        Path('db').mkdir()
        self.enterContext(patch.object(limits,'_buckets',limits.OrderedDict()))
        self.enterContext(patch.object(routes.feature_audit,'log_action',AsyncMock()))
        self.guard=self.enterContext(patch.object(nuke_guard,'should_skip',return_value=False))
        self.guild=NS(id=GID,name='Synthetic',owner_id=ACTOR+99,roles=[],
                      me=NS(guild_permissions=discord.Permissions.all(),top_role=NS(position=100)))
        self.guild.get_member=lambda uid:None
        self.bot=NS(user=NS(id=900),get_guild=lambda gid:self.guild if gid==GID else None,get_cog=lambda _:object())
        async with aiosqlite.connect('db/anti.db') as db:
            await routes._ensure_schema(db)
            await db.execute('CREATE TABLE extraowners(guild_id INTEGER,owner_id INTEGER)')
            await db.execute('INSERT INTO antinuke VALUES(?,1)',(GID,));await db.commit()
        app=FastAPI();app.include_router(routes.router,prefix='/antinuke');app.dependency_overrides[get_bot]=lambda:self.bot
        self.client=httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test')
        self.addAsyncCleanup(self.client.aclose)
    async def save(self,key='ban',**overrides):
        return await self.client.patch(f'/antinuke/{GID}/thresholds',json={'action':key,'advanced':True,'limit':2,'window_seconds':30,**overrides})
    async def test_http_persistence_validation_and_legacy_defaults(self):
        self.assertEqual(set(routes.ACTIONS),set(limits.ACTIONS))
        result=(await self.client.get(f'/antinuke/{GID}')).json()
        self.assertTrue(all(not row['threshold']['advanced'] for row in result['actions']))
        self.assertEqual((await self.save(window_seconds=120)).status_code,200)
        self.assertEqual((await limits.get(GID,'ban'))['window_seconds'],120)
        result=(await self.client.get(f'/antinuke/{GID}')).json()
        self.assertEqual(next(row for row in result['actions'] if row['key']=='ban')['threshold']['limit'],2)
        for invalid in ({'limit':-1},{'limit':101},{'limit':True},{'limit':'2'},{'window_seconds':0},{'window_seconds':3601},{'window_seconds':2.5},{'advanced':'true'}):
            self.assertEqual((await self.save(**invalid)).status_code,422,invalid)
        self.assertEqual((await self.save(key='invented')).status_code,400)
        self.assertEqual((await limits.get(GID,'ban'))['window_seconds'],120)
        self.assertEqual((await self.client.patch('/antinuke/999/thresholds',json={'action':'ban','advanced':True,'limit':2,'window_seconds':30})).status_code,404)
    async def test_toggling_master_or_area_resets_pending_counts(self):
        for path,payload in [('',{'status':False}),('/modules',{'action':'ban','enabled':False})]:
            await self.save()
            rule=await limits.get(GID,'ban')
            for event in (1,2):self.assertFalse(limits.reached(GID,'ban',ACTOR,settings=rule,event_id=event))
            response=await self.client.patch(f'/antinuke/{GID}'+path,json=payload)
            self.assertEqual(response.status_code,200)
            new_rule=await limits.get(GID,'ban');self.assertGreater(new_rule['revision'],rule['revision'])
            self.assertFalse(limits.reached(GID,'ban',ACTOR,settings=new_rule,event_id=3))

    async def test_database_read_failure_keeps_strict_protection(self):
        with patch.object(limits,'DB_PATH','db/missing/anti.db'):
            self.assertFalse((await limits.get(GID,'ban'))['advanced'])
    async def test_all_seventeen_listeners_wait_before_ban_or_repair(self):
        for key,module_name,class_name,callback,enforce in CASES:
            with self.subTest(module=module_name):
                limits._buckets.clear();self.assertEqual((await self.save(key)).status_code,200)
                module=importlib.import_module('cogs.antinuke.'+module_name)
                cog=getattr(module,class_name)(self.bot)
                if hasattr(cog,'is_blacklisted_guild'):cog.is_blacklisted_guild=AsyncMock(return_value=False)
                effect=AsyncMock();setattr(cog,enforce,effect)
                if module_name=='antieveryone':cog.delete_everyone_messages=AsyncMock()
                # Old guild-wide audit cooldown must not prevent high custom thresholds.
                if hasattr(cog,'can_fetch_audit'):cog.can_fetch_audit=lambda *args,**kwargs:False
                actor=NS(id=ACTOR,bot=False)
                entry=NS(id=1,user=actor,created_at=datetime.now(timezone.utc),target=NS(id=101),extra=None)
                if hasattr(cog,'fetch_audit_logs'):cog.fetch_audit_logs=AsyncMock(return_value=entry)
                role=NS(id=101,guild=self.guild,permissions=discord.Permissions(administrator=True))
                before=NS(id=101,guild=self.guild,roles=[])
                after=NS(id=101,guild=self.guild,roles=[role],bot=True)
                channel=NS(id=101,guild=self.guild)
                message=NS(id=1,guild=self.guild,author=actor,mention_everyone=True,channel=channel,created_at=datetime.now(timezone.utc))
                args= (self.guild,after) if key=='ban' else (before,after) if key in ('memup','chup','rlup') else (self.guild,self.guild) if key=='serverup' else (message,) if key=='meneve' else (after,) if key in ('kick','prune','botadd') else (role,) if key in ('rlcr','rldl') else (self.guild,) if module_name=='antiIntegration' else (channel,)
                with patch.object(module.asyncio,'sleep',AsyncMock()):
                    for number in range(1,4):
                        entry.id=number;message.id=number
                        await getattr(cog,callback)(*args)
                        self.assertEqual(effect.await_count,int(number==3),(module_name,number))
    async def test_largest_threshold_handles_a_full_real_audit_burst(self):
        from cogs.antinuke.antiban import AntiBan
        await self.save(limit=100)
        cog=AntiBan(self.bot);cog.ban_executor=AsyncMock()
        now=datetime.now(timezone.utc);actor=NS(id=ACTOR)
        entries=[NS(id=index,target=NS(id=index),user=actor,created_at=now) for index in range(101,0,-1)]
        def logs(**kwargs):
            async def iterator():
                for entry in entries[:kwargs.get('limit',1)]:yield entry
            return iterator()
        self.guild.audit_logs=logs
        for index in range(1,102):
            await cog.on_member_ban(self.guild,NS(id=index))
            self.assertEqual(cog.ban_executor.await_count,int(index==101))

    async def test_self_admin_escalation_is_still_immediate(self):
        from cogs.antinuke.anti_member_update import AntiMemberUpdate
        await self.save('memup',limit=100)
        cog=AntiMemberUpdate(self.bot);cog.is_blacklisted_guild=AsyncMock(return_value=False)
        cog.handle_self_escalation=AsyncMock();cog.take_action_and_revert=AsyncMock()
        role=NS(id=5,permissions=discord.Permissions(administrator=True))
        before=NS(id=ACTOR,guild=self.guild,roles=[])
        after=NS(id=ACTOR,guild=self.guild,roles=[role])
        cog.fetch_audit_logs=AsyncMock(return_value=NS(id=1,user=NS(id=ACTOR),created_at=datetime.now(timezone.utc)))
        await cog.on_member_update(before,after)
        cog.handle_self_escalation.assert_awaited_once();cog.take_action_and_revert.assert_not_awaited()
        self.assertFalse(limits._buckets)

    async def test_webhook_callbacks_match_channel_not_webhook_identity(self):
        entry=NS(id=9,target=NS(id=800,channel_id=501),created_at=datetime.now(timezone.utc))
        def logs(**kwargs):
            async def iterator():yield entry
            return iterator()
        self.guild.audit_logs=logs
        for name in ('antiwebhook','antiwebhookcr','antiwebhookdl'):
            case=next(item for item in CASES if item[1]==name)
            module=importlib.import_module('cogs.antinuke.'+name);cog=getattr(module,case[2])(self.bot)
            self.assertIs(await cog.fetch_audit_logs(self.guild,discord.AuditLogAction.webhook_create,501),entry)
            self.assertIsNone(await cog.fetch_audit_logs(self.guild,discord.AuditLogAction.webhook_create,502))
        deleted=NS(target=NS(id=800),before=NS(channel=NS(id=501)))
        self.assertEqual(limits.webhook_channels(deleted),{501})

    async def test_exemptions_do_not_consume_threshold(self):
        from cogs.antinuke.antiban import AntiBan
        await self.save();cog=AntiBan(self.bot);cog.ban_executor=AsyncMock()
        entry=NS(id=1,user=NS(id=ACTOR),created_at=datetime.now(timezone.utc))
        cog.fetch_audit_logs=AsyncMock(return_value=entry)
        self.guard.return_value=True
        await cog.on_member_ban(self.guild,NS(id=10))
        self.assertFalse(limits._buckets);cog.ban_executor.assert_not_awaited()
        self.guard.return_value=False
        async with aiosqlite.connect('db/anti.db') as db:
            await db.execute('INSERT INTO whitelisted_users(guild_id,user_id,ban) VALUES(?,?,1)',(GID,ACTOR));await db.commit()
        await cog.on_member_ban(self.guild,NS(id=11))
        self.assertFalse(limits._buckets);cog.ban_executor.assert_not_awaited()
    async def test_audit_search_handles_bursts_targets_duplicates_and_webhook_channels(self):
        actor=NS(id=ACTOR);now=datetime.now(timezone.utc)
        entries=[NS(id=3,target=NS(id=303),user=actor,extra=None,created_at=now),NS(id=2,target=NS(id=202),user=actor,extra=None,created_at=now)]
        def logs(**kwargs):
            async def iterator():
                for entry in entries:yield entry
            return iterator()
        self.guild.audit_logs=logs
        found=await limits.audit_entry(self.guild,discord.AuditLogAction.ban,'ban',target_id=202)
        self.assertEqual(found.id,2)
        rule={**limits.DEFAULTS,'advanced':True}
        limits.reached(GID,'ban',ACTOR,settings=rule,event_id=2)
        self.assertIsNone(await limits.audit_entry(self.guild,discord.AuditLogAction.ban,'ban',target_id=202))
        entries[0].target.channel_id=501
        self.assertIsNone(await limits.audit_entry(self.guild,discord.AuditLogAction.webhook_create,'mngweb',channel_id=502))
        self.assertEqual((await limits.audit_entry(self.guild,discord.AuditLogAction.webhook_create,'mngweb',channel_id=501)).id,3)

if __name__=='__main__':unittest.main()
