"""Real SQLite/FastAPI/V2 tests; all Discord and entitlement I/O is synthetic."""
import asyncio
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import types
import unittest
from unittest.mock import AsyncMock, Mock, patch

BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BOT))
for name, directory in (('utils','utils'),('api','api'),('api.routes','api/routes')):
    if name not in sys.modules:
        module=types.ModuleType(name);module.__path__=[str(BOT/directory)];sys.modules[name]=module
import discord
from fastapi import HTTPException
from starlette.requests import Request
from utils import rp_store, rp_assistant, server_beta, case_menu_store as store, case_menu as service
from api.routes import case_menu as routes

GID=1558791919444697191
UID='1033826242270609449'
CID='1562841979165876295'
EVENT={'action':'Banned a player','actor_roblox':'17','actor_name':'Moderator','target_roblox':'18','target_name':'Player'}


class Cases(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(rp_store,'DB_PATH',tmp.name+'/rp.db'))
        self.premium=self.enterContext(patch.object(server_beta.feature_gates,'can_configure_premium_guild',return_value=True))
        self.enterContext(patch.object(service.guild_modules,'is_enabled',return_value=True))
        self.enterContext(patch.object(service.application_emojis,'load_collection',return_value={}))
        service._delivery_lock=asyncio.Lock()
        await server_beta.approve(GID,UID,True)
        await rp_store.save(GID,{**rp_store.DEFAULTS,'enabled':True},UID)
        self.config=await store.configure(GID,{'enabled':True,'channel_id':CID},UID)

    async def profile(self,gid=GID,uid=UID,rid='17',name='Moderator',status='manual'):
        async with rp_store.connection() as db:
            await db.execute('INSERT INTO rp_profiles(guild_id,user_id,roblox_id,name,status) VALUES(?,?,?,?,?)',(str(gid),str(uid),rid,name,status))
            await db.commit()

    async def make(self,action='Banned a player',mid='111'):
        await store.import_events(GID,'222',mid,time.time(),[{**EVENT,'action':action}],self.config)
        return (await store.entries(GID))['items'][0]

    async def test_approval_and_active_server_premium_are_both_required(self):
        self.assertTrue((await server_beta.access(GID))['eligible'])
        self.premium.return_value=False
        self.assertEqual(await server_beta.access(GID),{'approved':True,'premium':False,'eligible':False})
        self.premium.return_value=True
        await server_beta.approve(GID,UID,False)
        self.assertFalse((await server_beta.access(GID))['eligible'])
        self.assertTrue((await server_beta.access(GID))['premium'])

    async def test_invalid_ids_and_nonboolean_approval_rejected(self):
        for value in ('1','abc','9223372036854775808','../123456789012345678'):
            with self.assertRaises(ValueError): await server_beta.approve(value,UID,True)
        with self.assertRaises(ValueError): await server_beta.approve(GID,UID,'true')

    async def test_future_beta_commands_cannot_bypass_with_owner_tester_or_global_flag(self):
        gates=server_beta.feature_gates
        ctx=types.SimpleNamespace(author=types.SimpleNamespace(id=int(UID)),guild=types.SimpleNamespace(id=GID),command=types.SimpleNamespace(qualified_name='newbeta',reset_cooldown=Mock()))
        from utils import dashboard_roles
        with patch.object(gates,'BETA_COMMANDS',{'newbeta'}),patch.object(gates.flags,'is_enabled',return_value=False),patch.object(dashboard_roles,'has_owner_privilege',return_value=True),patch.object(dashboard_roles,'is_tester',return_value=True):
            self.assertTrue(await gates.global_feature_check(ctx))
            await server_beta.approve(GID,UID,False)
            with self.assertRaises(gates.FeatureBlocked):await gates.global_feature_check(ctx)
            await server_beta.approve(GID,UID,True);self.premium.return_value=False
            with self.assertRaises(gates.FeatureBlocked):await gates.global_feature_check(ctx)

    async def test_deleted_association_cannot_be_reused_for_a_case(self):
        await self.profile()
        async with rp_store.connection() as db:
            await db.execute('INSERT INTO rp_erased VALUES(?,?,?)',(str(GID),UID,time.time()));await db.commit()
        await store.import_events(GID,'222','111',time.time(),[EVENT],self.config)
        self.assertEqual((await store.entries(GID))['total'],0)

    async def test_without_link_no_case_and_other_guild_link_is_not_used(self):
        await self.profile(gid=GID+1)
        await store.import_events(GID,'222','111',time.time(),[EVENT],self.config)
        self.assertEqual((await store.entries(GID))['total'],0)

    async def test_conflicting_duplicate_and_erased_profiles_are_not_used(self):
        await self.profile(status='conflict')
        await store.import_events(GID,'222','111',time.time(),[EVENT],self.config)
        self.assertEqual((await store.entries(GID))['total'],0)
        async with rp_store.connection() as db:
            await db.execute("UPDATE rp_profiles SET status='manual'");await db.commit()
        await self.profile(uid=str(int(UID)+1))
        await store.import_events(GID,'222','112',time.time(),[EVENT],self.config)
        self.assertEqual((await store.entries(GID))['total'],0)

    async def test_exact_username_link_supported_but_display_and_fuzzy_names_rejected(self):
        await self.profile()
        for index,name in enumerate(('Moderat0r','Moderator Display')):
            await store.import_events(GID,'222',str(index),time.time(),[{**EVENT,'actor_roblox':'','actor_name':name}],self.config)
        self.assertEqual((await store.entries(GID))['total'],0)
        await store.import_events(GID,'222','99',time.time(),[{**EVENT,'actor_roblox':'','actor_name':'mOdErAtOr'}],self.config)
        self.assertEqual((await store.entries(GID))['items'][0]['actor_id'],UID)

    async def test_id_is_authoritative_even_if_username_matches_another_link(self):
        await self.profile()
        await store.import_events(GID,'222','111',time.time(),[{**EVENT,'actor_roblox':'999'}],self.config)
        self.assertEqual((await store.entries(GID))['total'],0)

    async def test_only_kicks_and_bans_since_activation_and_enabled_types_imported(self):
        await self.profile()
        events=[{**EVENT,'action':x} for x in ('Unbanned a player','Warned a player','ban everyone','Kicked a player','Banned a player')]
        self.assertEqual(await store.import_events(GID,'222','old',self.config['enabled_since']-1,events,self.config),0)
        self.assertEqual(await store.import_events(GID,'222','new',time.time(),events,self.config),2)
        self.assertEqual(await store.import_events(GID,'222','only',time.time(),events,{**self.config,'bans':False}),1)

    async def test_replay_parallel_scan_and_message_edit_do_not_duplicate_or_reassign_case(self):
        await self.profile()
        results=await asyncio.gather(*(store.import_events(GID,'222','111',time.time(),[EVENT],self.config) for _ in range(6)))
        self.assertEqual(sum(results),1)
        row=(await store.entries(GID))['items'][0]
        await store.import_events(GID,'222','111',time.time(),[{**EVENT,'action':'Kicked a player','target_name':'Someone else'}],self.config)
        self.assertEqual((await store.entries(GID))['total'],1)
        self.assertEqual((await store.get(row['id']))['target_name'],'Player')

    async def test_unknown_reason_and_duration_remain_null(self):
        await self.profile();row=await self.make()
        self.assertIsNone(row['reason']);self.assertIsNone(row['duration_mode']);self.assertIsNone(row['duration_days'])
        self.assertEqual((await store.entries(GID+1))['items'],[])

    async def test_only_recorded_moderator_can_complete_and_racing_submit_wins_once(self):
        await self.profile();row=await self.make()
        with self.assertRaises(PermissionError):await store.complete(row['id'],'999','Reason','permanent')
        results=await asyncio.gather(store.complete(row['id'],UID,'Reason','permanent'),store.complete(row['id'],UID,'Other','days','3'),return_exceptions=True)
        self.assertEqual(sum(isinstance(x,dict) for x in results),1)
        self.assertEqual((await store.get(row['id']))['revision'],2)

    async def test_kick_has_no_duration_and_explicit_no_reason_is_saved(self):
        await self.profile();row=await self.make('Kicked a player')
        value=await store.complete(row['id'],UID,'',no_reason=True)
        self.assertEqual(value['reason'],'');self.assertIsNone(value['duration_mode']);self.assertIsNone(value['duration_days'])

    async def test_ban_days_support_one_billion_without_datetime_overflow(self):
        await self.profile();row=await self.make()
        value=await store.complete(row['id'],UID,'Rule violation','days','1000000000')
        self.assertEqual(value['duration_days'],1_000_000_000)
        view=service.card(value)
        self.assertIn('1,000,000,000',json.dumps(view.to_components()))

    async def test_ban_duration_and_reason_validation(self):
        for mode,days in (('days','0'),('days','1000000001'),('days','1.5'),('days','-1'),('days','1e9'),('anything','3')):
            with self.assertRaises(ValueError):store.details('ban','reason',mode,days)
        with self.assertRaises(ValueError):store.details('ban','', 'permanent')
        self.assertEqual(store.details('ban','', 'permanent',no_reason=True),('', 'permanent',None))

    async def test_runtime_premium_loss_beta_revocation_or_rp_disabled_stops_import(self):
        await self.profile()
        self.premium.return_value=False
        await service.ingest(GID,'222','111',time.time(),[EVENT])
        self.premium.return_value=True
        await server_beta.approve(GID,UID,False)
        await service.ingest(GID,'222','112',time.time(),[EVENT])
        await server_beta.approve(GID,UID,True)
        await rp_store.save(GID,{**rp_store.DEFAULTS,'enabled':False},UID)
        await service.ingest(GID,'222','113',time.time(),[EVENT])
        self.assertEqual((await store.entries(GID))['total'],0)

    async def test_real_rp_log_ingestion_uses_author_not_target_for_dm(self):
        await self.profile()
        embed=discord.Embed(title='Moderation action')
        for name,value in [('Action','Banned a player'),('Author','https://www.roblox.com/users/17/profile'),('Target','https://www.roblox.com/users/18/profile')]:embed.add_field(name=name,value=value)
        message=types.SimpleNamespace(guild=types.SimpleNamespace(id=GID),channel=types.SimpleNamespace(id=222),id=111,created_at=discord.utils.utcnow(),edited_at=None,content='',author=types.SimpleNamespace(id=333,bot=True),webhook_id=None,embeds=[embed])
        await rp_assistant.ingest(message,{'kind':'logs','sender_ids':['333'],'mapping':{}})
        row=(await store.entries(GID))['items'][0]
        self.assertEqual(row['actor_id'],UID);self.assertEqual(row['target_roblox'],'18')

    async def test_untrusted_log_sender_cannot_inject_cases(self):
        await self.profile()
        embed=discord.Embed();embed.add_field(name='Author',value='Moderator');embed.add_field(name='Action',value='Banned a player')
        msg=types.SimpleNamespace(guild=types.SimpleNamespace(id=GID),channel=types.SimpleNamespace(id=222),id=111,created_at=discord.utils.utcnow(),content='',author=types.SimpleNamespace(id=999,bot=True),webhook_id=None,embeds=[embed])
        await rp_assistant.ingest(msg,{'kind':'logs','sender_ids':['333'],'mapping':{}})
        self.assertEqual((await store.entries(GID))['total'],0)

    async def test_components_v2_distinct_dm_buttons_custom_copy_and_persistent_id(self):
        await self.profile()
        for action,label in [('Kicked a player','Enter reason'),('Banned a player','Enter reason and duration')]:
            row=await self.make(action,action)
            components=service.card(row,{**self.config,'dm_kick_text':'Custom kick','dm_ban_text':'Custom ban'},dm=True).to_components()
            data=json.dumps(components)
            self.assertIn(label,data);self.assertIn('eh_case:'+row['id'],data);self.assertIn('support-footer.gif',data)
            self.assertIn('Custom kick' if row['action']=='kick' else 'Custom ban',data)
            self.assertEqual(components[0]['type'],17)
            self.assertLessEqual(len(service.CaseModal(row,'days' if row['action']=='ban' else None).children),2)

    async def test_public_panel_updates_in_place_without_new_dm(self):
        await self.profile();row=await self.make()
        channel=Mock(spec=discord.TextChannel)
        channel.send=AsyncMock(return_value=types.SimpleNamespace(id=444))
        message=types.SimpleNamespace(edit=AsyncMock())
        channel.get_partial_message=Mock(return_value=message)
        dm_message=types.SimpleNamespace(edit=AsyncMock())
        dm=types.SimpleNamespace(get_partial_message=Mock(return_value=dm_message))
        user=types.SimpleNamespace(send=AsyncMock(return_value=types.SimpleNamespace(id=555)),create_dm=AsyncMock(return_value=dm))
        bot=types.SimpleNamespace(get_guild=lambda _:types.SimpleNamespace(get_channel=lambda _:channel),get_user=lambda _:user)
        await service.deliver(bot,GID)
        self.assertEqual(channel.send.await_count,1);self.assertEqual(user.send.await_count,1)
        await store.complete(row['id'],UID,'Rule violation','days','7')
        await service.deliver(bot,GID)
        self.assertEqual(channel.send.await_count,1);self.assertEqual(user.send.await_count,1)
        self.assertEqual(message.edit.await_count,1)
        self.assertIn('Rule violation',json.dumps(message.edit.call_args.kwargs['view'].to_components()))
        self.assertEqual(dm_message.edit.await_count,1)
        confirmation=json.dumps(dm_message.edit.call_args.kwargs['view'].to_components())
        self.assertIn('submitted successfully',confirmation)
        self.assertIn('Rule violation',confirmation);self.assertIn('7 days',confirmation)
        self.assertNotIn('eh_case:',confirmation)
        self.assertEqual((await store.get(row['id']))['dm_revision'],2)

    async def test_closed_dms_are_recorded_and_not_retried_every_tick(self):
        await self.profile();row=await self.make()
        channel=Mock(spec=discord.TextChannel);channel.send=AsyncMock(return_value=types.SimpleNamespace(id=444))
        user=types.SimpleNamespace(send=AsyncMock(side_effect=discord.Forbidden(types.SimpleNamespace(status=403,reason='Forbidden'),{'message':'closed','code':50007})))
        bot=types.SimpleNamespace(get_guild=lambda _:types.SimpleNamespace(get_channel=lambda _:channel),get_user=lambda _:user)
        await service.deliver(bot,GID);await service.deliver(bot,GID)
        self.assertEqual((await store.get(row['id']))['dm_state'],'closed');self.assertEqual(user.send.await_count,1)

    async def test_channel_failure_does_not_suppress_moderator_dm_and_retries_are_delayed(self):
        await self.profile();row=await self.make()
        channel=Mock(spec=discord.TextChannel)
        channel.send=AsyncMock(side_effect=discord.Forbidden(types.SimpleNamespace(status=403,reason='Forbidden'),{'message':'denied','code':50013}))
        user=types.SimpleNamespace(send=AsyncMock(return_value=types.SimpleNamespace(id=555)))
        bot=types.SimpleNamespace(get_guild=lambda _:types.SimpleNamespace(get_channel=lambda _:channel),get_user=lambda _:user)
        await service.deliver(bot,GID)
        fresh=await store.get(row['id'])
        self.assertEqual(fresh['dm_state'],'sent');self.assertIsNone(fresh['panel_id'])
        self.assertEqual(fresh['delivery_error'],'discord_403');self.assertGreater(fresh['retry_at'],time.time()+40)
        await service.deliver(bot,GID);self.assertEqual(channel.send.await_count,1);self.assertEqual(user.send.await_count,1)

    async def test_persistent_button_rechecks_actor_and_current_server_entitlement(self):
        await self.profile();row=await self.make()
        interaction=types.SimpleNamespace(user=types.SimpleNamespace(id=int(UID)+1))
        with self.assertRaises(PermissionError):await service.permitted(interaction,row['id'])
        interaction.user.id=int(UID)
        interaction.client=types.SimpleNamespace(get_guild=lambda _:True,user=types.SimpleNamespace(id=123))
        with patch('utils.custom_bots.owns',return_value=True):
            self.premium.return_value=False
            with self.assertRaises(PermissionError):await service.permitted(interaction,row['id'])

    async def test_global_admin_required_and_unsigned_or_foreign_guild_proof_rejected(self):
        with patch('api.routes.claudex.dashboard_roles.is_owner',return_value=False),patch('api.routes.claudex.dashboard_roles.get_assignments',return_value=[]):
            with self.assertRaises(HTTPException):await routes.approvals(UID,object())
        request=Request({'type':'http','method':'GET','path':'/api/v1/case-menu/'+str(GID),'headers':[],'state':{}})
        with self.assertRaises(HTTPException):routes.actor(request)
        request.state.trusted_actor={'service':'bff','actor':UID,'headers':{'x-dashboard-guild-access':str(GID+1)}}
        with self.assertRaises(HTTPException):routes.actor(request)

    async def test_locked_state_does_not_expose_cases_or_configuration(self):
        await self.profile();await self.make()
        self.premium.return_value=False
        value=await routes.state(types.SimpleNamespace(get_guild=lambda _:object()),GID,UID)
        self.assertNotIn('records',value);self.assertNotIn('settings',value)

    async def test_enabling_requires_rp_and_no_untrusted_client_config_fields(self):
        await rp_store.save(GID,{**rp_store.DEFAULTS,'enabled':False},UID)
        with self.assertRaises(HTTPException) as result:
            await routes.state(types.SimpleNamespace(get_guild=lambda _:object()),GID,UID,routes.Settings(enabled=True,channel_id=CID))
        self.assertEqual(result.exception.status_code,409)
        with self.assertRaises(ValueError):routes.Settings(enabled=True,enabled_since=0)

    async def test_custom_bot_worker_accepts_only_its_own_case_menu_scope(self):
        from api.custom_bot_routing import CustomBotRoutingMiddleware
        from utils import custom_bots
        from starlette.responses import JSONResponse
        import httpx
        async def app(scope,receive,send):
            await JSONResponse({'ok':True})(scope,receive,send)
        with patch.object(custom_bots,'WORKER',True),patch.object(custom_bots,'WORKER_GUILD',GID):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=CustomBotRoutingMiddleware(app)),base_url='http://fixture') as client:
                self.assertEqual((await client.get(f'/api/v1/case-menu/{GID}')).status_code,200)
                self.assertEqual((await client.get(f'/api/v1/case-menu/{GID+1}')).status_code,403)
                self.assertEqual((await client.get('/api/v1/case-menu/admin/servers')).status_code,403)

    async def test_case_api_uses_server_language_scope_without_rewriting_authored_copy(self):
        from api.guild_language import GuildLanguageMiddleware
        from utils import guild_locale
        from starlette.responses import JSONResponse
        import httpx
        seen=[]
        value={'settings':{'dm_kick_text':'Welcome','dm_ban_text':'Bewerbungen'},'preview':{'title':'Bewerbungen'}}
        async def app(scope,receive,send):
            seen.append(guild_locale.current_guild())
            await JSONResponse(value)(scope,receive,send)
        with patch.dict(guild_locale._languages,{GID:'de'}):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=GuildLanguageMiddleware(app)),base_url='http://fixture') as client:
                response=await client.get(f'/api/v1/case-menu/{GID}')
        self.assertEqual(seen,[GID]);self.assertEqual(response.json(),value)
        self.assertIsNone(guild_locale.current_guild())

    async def test_separate_channels_route_kicks_and_bans_without_moving_existing_cases(self):
        await self.profile()
        old=await self.make('Kicked a player','old')
        config=await store.configure(GID,{'channel_mode':'separate','kick_channel_id':str(int(CID)+1),'ban_channel_id':str(int(CID)+2)},UID)
        await store.import_events(GID,'222','new',time.time(),[{**EVENT,'action':'Kicked a player'},EVENT],config)
        rows=(await store.entries(GID))['items']
        self.assertEqual(next(r for r in rows if r['id']==old['id'])['channel_id'],CID)
        self.assertEqual(next(r for r in rows if r['source_message']=='new' and r['action']=='kick')['channel_id'],str(int(CID)+1))
        self.assertEqual(next(r for r in rows if r['source_message']=='new' and r['action']=='ban')['channel_id'],str(int(CID)+2))

    async def test_legacy_settings_default_to_combined_and_color_cannot_be_set(self):
        async with rp_store.connection() as db:
            await db.execute('UPDATE case_menu_settings SET config=? WHERE guild_id=?',(json.dumps({'enabled':True,'channel_id':CID,'kicks':True,'bans':True}),str(GID)));await db.commit()
        config=await store.settings(GID)
        self.assertEqual(config['channel_mode'],'combined')
        await self.profile()
        await store.import_events(GID,'222','new',time.time(),[{**EVENT,'action':'Kicked a player'},EVENT],config)
        self.assertEqual({r['channel_id'] for r in (await store.entries(GID))['items']},{CID})
        with self.assertRaises(ValueError):routes.Settings(color='#ff0000')
        with self.assertRaises(ValueError):routes.Settings(channel_mode='anything')

    async def test_separate_setup_requires_each_enabled_destination_and_rejects_source_channel(self):
        channel=Mock(spec=discord.TextChannel)
        guild=types.SimpleNamespace(text_channels=[channel],get_channel=lambda _:channel)
        bot=types.SimpleNamespace(get_guild=lambda _:guild)
        rp={**rp_store.DEFAULTS,'enabled':True,'sources':[{'kind':'logs','channel_id':str(int(CID)+10)}]}
        with patch.object(routes.rp_store,'settings',AsyncMock(return_value=rp)),patch.object(routes.rp_assistant,'readable_sources',return_value=rp['sources']),patch.object(routes.bot_permissions,'allows',return_value=True):
            with self.assertRaises(HTTPException):await routes.state(bot,GID,UID,routes.Settings(enabled=True,channel_mode='separate',kick_channel_id=CID))
            with self.assertRaises(HTTPException):await routes.state(bot,GID,UID,routes.Settings(enabled=True,channel_mode='separate',kick_channel_id=CID,ban_channel_id=str(int(CID)+10)))
            channel.id=int(CID);channel.name='kicks'
            result=await routes.state(bot,GID,UID,routes.Settings(enabled=True,channel_mode='separate',kick_channel_id=CID,bans=False))
            self.assertEqual(result['settings']['kick_channel_id'],CID)

    async def test_completed_kick_dm_is_short_confirmation_without_button_or_duration(self):
        await self.profile();row=await self.make('Kicked a player')
        row=await store.complete(row['id'],UID,'',no_reason=True)
        value=json.dumps(service.card(row,{'dm_kick_text':'Please enter your reason'},dm=True).to_components())
        self.assertIn('Reason submitted successfully',value)
        self.assertIn('No reason available',value);self.assertIn('Kick',value)
        self.assertNotIn('eh_case:',value);self.assertNotIn('Please enter',value);self.assertNotIn('Duration',value)

    async def test_compact_card_uses_existing_custom_icons_and_fixed_accent(self):
        await self.profile();row=await self.make()
        icons={f'neutral_{name}':f'<:ct_{name}:123456789012345678>' for name in ('gavel','moderator','member','edit','clock','id','calendar','external_link')}
        with patch.object(service.application_emojis,'load_collection',return_value=icons):
            components=service.card(row).to_components();value=json.dumps(components)
        self.assertEqual(components[0]['accent_color'],0x909090)
        for icon in icons.values():self.assertIn(icon,value)
        self.assertLess(len(value),5000)

    async def test_modal_updates_original_dm_even_when_opened_from_ban_duration_picker(self):
        await self.profile();row=await self.make()
        await store.delivery(row['id'],dm_state='sent',dm_id='555',dm_revision=1,panel_id='444',panel_revision=1)
        dm_message=types.SimpleNamespace(edit=AsyncMock())
        dm=types.SimpleNamespace(get_partial_message=Mock(return_value=dm_message))
        user=types.SimpleNamespace(create_dm=AsyncMock(return_value=dm),send=AsyncMock())
        bot=types.SimpleNamespace(get_user=lambda _:user)
        interaction=types.SimpleNamespace(client=bot,user=types.SimpleNamespace(id=int(UID)),message=types.SimpleNamespace(id=999),response=types.SimpleNamespace(defer=AsyncMock()),followup=types.SimpleNamespace(send=AsyncMock()))
        modal=service.CaseModal(row,'days');modal.reason._value='FRP';modal.days._value='2'
        with patch.object(service,'permitted',AsyncMock(return_value=row)):await modal.on_submit(interaction)
        dm.get_partial_message.assert_called_once_with(555)
        value=json.dumps(dm_message.edit.call_args.kwargs['view'].to_components())
        self.assertIn('FRP',value);self.assertIn('2 days',value);self.assertNotIn('eh_case:',value)
        self.assertEqual(user.send.await_count,0)
        self.assertEqual((await store.get(row['id']))['dm_revision'],2)

    async def test_failed_confirmation_edit_preserves_details_and_retries_after_restart(self):
        await self.profile();row=await self.make()
        await store.delivery(row['id'],dm_state='sent',dm_id='555',dm_revision=1,panel_id='444',panel_revision=2)
        row=await store.complete(row['id'],UID,'Rule violation','permanent')
        error=discord.HTTPException(types.SimpleNamespace(status=500,reason='Error'),{'message':'temporary','code':0})
        dm_message=types.SimpleNamespace(edit=AsyncMock(side_effect=error))
        dm=types.SimpleNamespace(get_partial_message=Mock(return_value=dm_message))
        user=types.SimpleNamespace(create_dm=AsyncMock(return_value=dm),send=AsyncMock())
        bot=types.SimpleNamespace(get_user=lambda _:user,get_guild=lambda _:object())
        self.assertFalse(await service.confirm_submission(bot,row))
        self.assertEqual((await store.get(row['id']))['reason'],'Rule violation')
        self.assertEqual((await store.pending(GID))[0]['dm_revision'],1)
        service._delivery_lock=asyncio.Lock();dm_message.edit.side_effect=None
        await service.deliver(bot,GID)
        self.assertEqual((await store.get(row['id']))['dm_revision'],2)
        self.assertEqual(await store.pending(GID),[]);self.assertEqual(user.send.await_count,0)

    async def test_deleted_confirmation_dm_is_not_recreated_or_sent_again(self):
        await self.profile();row=await self.make()
        await store.delivery(row['id'],dm_state='sent',dm_id='555',dm_revision=1,panel_id='444',panel_revision=2)
        row=await store.complete(row['id'],UID,'Reason','days','4')
        dm_message=types.SimpleNamespace(edit=AsyncMock(side_effect=discord.NotFound(types.SimpleNamespace(status=404,reason='Missing'),{'message':'deleted','code':10008})))
        user=types.SimpleNamespace(create_dm=AsyncMock(return_value=types.SimpleNamespace(get_partial_message=lambda _:dm_message)),send=AsyncMock())
        bot=types.SimpleNamespace(get_user=lambda _:user)
        self.assertFalse(await service.confirm_submission(bot,row))
        self.assertEqual((await store.get(row['id']))['dm_state'],'deleted');self.assertEqual(user.send.await_count,0)
        self.assertEqual(await store.pending(GID),[])

    async def test_existing_case_database_migrates_once_and_refreshes_messages_without_resending(self):
        await self.profile();row=await self.make()
        await store.delivery(row['id'],dm_state='sent',dm_id='555',panel_id='444',panel_revision=1)
        async with rp_store.connection() as db:
            await db.execute('ALTER TABLE case_menu_cases DROP COLUMN dm_revision');await db.commit()
        rp_store._initialized.discard(rp_store.DB_PATH)
        migrated=await store.get(row['id'])
        self.assertEqual(migrated['revision'],2);self.assertEqual(migrated['dm_revision'],0)
        self.assertEqual(migrated['dm_state'],'sent');self.assertEqual(migrated['dm_id'],'555')
        self.assertEqual((await store.get(row['id']))['revision'],2)
