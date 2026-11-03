"""SQLite and Components-v2 flows; fake Discord/Roblox, no live messages."""
import asyncio
from contextlib import asynccontextmanager
import json
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock,Mock,patch
import discord
from utils import nickname_store as store,nickname_service as service,rp_store,case_menu_store,guild_locale
from api.routes import nicknames as routes

GID=1558791919444697191
UID=1033826242270609449
CID=1562841979165876295
PROFILE={'id':'17','name':'RobloxModerator','display_name':'Display name','avatar':'https://tr.rbxcdn.com/avatar.png'}

class Nicknames(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(rp_store,'DB_PATH',tmp.name+'/rp.db'))
        self.enterContext(patch('utils.custom_bots.owns',return_value=True))
        self.enterContext(patch.object(service.guild_modules,'is_enabled',return_value=True))
        self.enterContext(patch.object(service.application_emojis,'load_collection',return_value={}))
        self.enterContext(patch.dict(guild_locale._languages,{GID:'en'}))
        self.enterContext(patch.object(routes.bot_permissions,'allows',return_value=True))
        service._locks={};service._cooldowns={};service._lookups=asyncio.Semaphore(4)
        await store.configure(GID,True,str(CID),False,UID)
        self.state=await store.prepare_panel(GID,CID)
        await store.update_panel(GID,panel_id='444')
        self.channel=Mock(spec=discord.TextChannel);self.channel.id=CID;self.channel.name='nicknames'
        self.channel.send=AsyncMock(side_effect=[NS(id=n) for n in range(1000,1020)])
        self.message=NS(edit=AsyncMock());self.channel.get_partial_message=Mock(return_value=self.message)
        self.guild=NS(id=GID,text_channels=[self.channel],get_channel=lambda _:self.channel)
        self.bot=NS(user=NS(id=123),get_guild=lambda _:self.guild)

    def interaction(self,uid=UID):
        return NS(user=NS(id=uid,name='discord.moderator',bot=False),guild_id=GID,channel_id=CID,client=self.bot,message=NS(id=444),
            response=NS(defer=AsyncMock(),edit_message=AsyncMock(),send_message=AsyncMock(),is_done=lambda:False),followup=NS(send=AsyncMock()),edit_original_response=AsyncMock())

    async def save(self,uid=UID,profile=PROFILE):
        await store.save_link(GID,uid,'discord.moderator',profile,self.state['token'])

    async def test_no_cancels_without_saving_and_preserves_existing_link(self):
        await self.save()
        view=service.Confirmation(GID,UID,self.state['token'],{**PROFILE,'id':'18','name':'AnotherUser'},False)
        interaction=self.interaction();await view.cancel(interaction)
        self.assertEqual((await store.links(GID))['items'][0]['roblox_id'],'17')
        self.assertIn('Nothing was saved',json.dumps(interaction.response.edit_message.call_args.kwargs['view'].to_components()))

    async def test_yes_saves_once_and_is_bound_to_discord_actor(self):
        view=service.Confirmation(GID,UID,self.state['token'],PROFILE,False)
        await view.accept(self.interaction(UID+1));self.assertEqual((await store.links(GID))['total'],0)
        interaction=self.interaction();await view.accept(interaction);await view.accept(interaction)
        row=(await store.links(GID))['items'][0]
        self.assertEqual(row['user_id'],str(UID));self.assertEqual(row['name'],'RobloxModerator')
        self.assertEqual(interaction.edit_original_response.await_count,1)

    async def test_modal_preview_is_private_and_does_not_persist_before_yes(self):
        modal=service.NicknameModal(GID,UID,self.state['token']);modal.username._value='@RobloxModerator'
        interaction=self.interaction()
        with patch.object(service,'lookup',AsyncMock(return_value=PROFILE)):await modal.on_submit(interaction)
        self.assertTrue(interaction.response.defer.call_args.kwargs['ephemeral'])
        self.assertTrue(interaction.followup.send.call_args.kwargs['ephemeral'])
        value=json.dumps(interaction.followup.send.call_args.kwargs['view'].to_components())
        self.assertIn('avatar.png',value);self.assertIn('RobloxModerator',value);self.assertIn('Is this you?',value)
        self.assertEqual((await store.links(GID))['total'],0)

    async def test_parallel_claims_cannot_assign_same_roblox_id_twice(self):
        results=await asyncio.gather(self.save(UID),self.save(UID+1),return_exceptions=True)
        self.assertEqual(sum(r is None for r in results),1);self.assertEqual((await store.links(GID))['total'],1)

    async def test_self_change_replaces_own_link(self):
        await self.save();await self.save(profile={**PROFILE,'id':'18','name':'NewUsername'})
        result=await store.links(GID);self.assertEqual(result['total'],1);self.assertEqual(result['items'][0]['name'],'NewUsername')

    async def test_stale_panel_and_changed_public_visibility_cannot_save(self):
        await store.configure(GID,True,str(CID),True,UID)
        with self.assertRaisesRegex(ValueError,'panel_changed'):await store.save_link(GID,UID,'user',PROFILE,self.state['token'],public=False)
        await store.prepare_panel(GID,CID)
        with self.assertRaisesRegex(ValueError,'panel_changed'):await self.save()
        self.assertEqual((await store.links(GID))['total'],0)

    async def test_pages_are_clamped_and_guilds_are_isolated(self):
        for n in range(10):await self.save(UID+n,{**PROFILE,'id':str(n+100),'name':'User'+str(n)})
        self.assertEqual((await store.links(GID+1))['total'],0)
        result=await store.links(GID,999)
        self.assertEqual(result['page'],1);self.assertEqual(len(result['items']),2);self.assertEqual(result['pages'],2)

    async def test_publication_sends_list_first_and_then_edits_without_duplicate_posts(self):
        await store.configure(GID,True,str(CID),True,UID);await service.reconcile(self.bot,GID,publish=True)
        self.assertEqual(self.channel.send.await_count,2)
        payloads=[json.dumps(call.kwargs['view'].to_components()) for call in self.channel.send.call_args_list]
        self.assertIn('Roblox account links',payloads[0]);self.assertIn('Register nickname',payloads[1])
        state=await store.panel(GID);self.assertEqual(state['list_id'],'1000');self.assertEqual(state['panel_id'],'1001')
        await service.reconcile(self.bot,GID,publish=True);self.assertEqual(self.channel.send.await_count,2)

    async def test_adding_list_above_existing_panel_rotates_token(self):
        await store.configure(GID,True,str(CID),True,UID);await service.reconcile(self.bot,GID,publish=True)
        self.assertNotEqual((await store.panel(GID))['token'],self.state['token'])
        self.assertIn('current Nicknames panel',json.dumps(self.message.edit.call_args_list[0].kwargs['view'].to_components()))

    async def test_disable_clears_panel_and_blocks_registration(self):
        await self.save();await store.configure(GID,False,None,False,UID);await service.reconcile(self.bot,GID,publish=True)
        value=json.dumps(self.message.edit.call_args.kwargs['view'].to_components())
        self.assertIn('currently disabled',value);self.assertNotIn('RobloxModerator',value)
        with self.assertRaises(ValueError):await service.guard(self.interaction(),GID,self.state['token'])

    async def test_free_api_never_checks_premium_or_beta(self):
        with patch('utils.feature_gates.can_configure_premium_guild',side_effect=AssertionError('Must stay free')),patch('utils.server_beta.access',side_effect=AssertionError('No Beta requirement')):
            result=await routes.perform(self.bot,GID,str(UID))
        self.assertTrue(result['free']);self.assertEqual(result['settings']['channel_id'],str(CID))

    async def test_guard_checks_guild_channel_message_and_module(self):
        for field,value in [('guild_id',GID+1),('channel_id',CID+1)]:
            interaction=self.interaction();setattr(interaction,field,value)
            with self.assertRaises(ValueError):await service.guard(interaction,GID,self.state['token'],'enter')
        interaction=self.interaction();interaction.message.id=999
        with self.assertRaises(ValueError):await service.guard(interaction,GID,self.state['token'],'enter')
        with patch.object(service.guild_modules,'is_enabled',return_value=False):
            with self.assertRaises(ValueError):await service.guard(self.interaction(),GID,self.state['token'])

    async def test_lookup_uses_only_official_endpoint_and_rejects_foreign_avatar_host(self):
        for name in ('Display name','https://evil.test/','@x','$(command)'):
            with self.assertRaises(ValueError):await service.lookup(name)
        response=NS(raise_for_status=lambda:None,json=lambda:{'data':[{'targetId':17,'state':'Completed','imageUrl':'https://evil.test/avatar.png'}]})
        client=NS(get=AsyncMock(return_value=response))
        @asynccontextmanager
        async def provider(*args,**kwargs):yield client
        with patch.object(service.rp_assistant,'resolve',AsyncMock(return_value=PROFILE)),patch.object(service,'provider_client',provider):value=await service.lookup('@RobloxModerator')
        self.assertIsNone(value['avatar']);self.assertEqual(client.get.call_args.args[0],'https://thumbnails.roblox.com/v1/users/avatar-headshot')

    async def test_failed_lookup_never_stores_a_link(self):
        modal=service.NicknameModal(GID,UID,self.state['token']);modal.username._value='RobloxModerator'
        with patch.object(service,'lookup',AsyncMock(side_effect=ValueError('username'))):await modal.on_submit(self.interaction())
        self.assertEqual((await store.links(GID))['total'],0)

    async def test_list_has_handles_banner_and_no_premium_or_beta_label(self):
        await self.save();value=json.dumps(service.list_view(GID,self.state,await store.links(GID)).to_components())
        for text in ('discord.moderator','RobloxModerator','support-footer.gif'):self.assertIn(text,value)
        self.assertNotIn('Premium',value);self.assertNotIn('BETA',value)

    async def test_remove_only_deletes_this_guilds_link(self):
        await self.save();await store.remove(GID+1,UID);self.assertEqual((await store.links(GID))['total'],1)
        await store.remove(GID,UID);self.assertEqual((await store.links(GID))['total'],0)

    async def test_cases_reuse_confirmed_nicknames_without_rp_profile(self):
        await self.save()
        async with rp_store.connection() as db:
            profile=await case_menu_store.linked_actor(db,GID,{'actor_roblox':'17','actor_name':'RobloxModerator'})
            other=await case_menu_store.linked_actor(db,GID+1,{'actor_roblox':'17','actor_name':'RobloxModerator'})
        self.assertEqual(profile['user_id'],str(UID));self.assertIsNone(other)

    async def test_conflicting_rp_and_nickname_links_do_not_misattribute_cases(self):
        await self.save()
        async with rp_store.connection() as db:
            await db.execute('INSERT INTO rp_profiles(guild_id,user_id,roblox_id,name,status) VALUES(?,?,?,?,?)',(str(GID),str(UID+1),'17','RobloxModerator','manual'));await db.commit()
            self.assertIsNone(await case_menu_store.linked_actor(db,GID,{'actor_roblox':'17','actor_name':'RobloxModerator'}))

    async def test_case_card_shows_both_handles(self):
        from utils import case_menu
        row={'guild_id':str(GID),'id':'a'*32,'action':'ban','actor_id':str(UID),'actor_discord_name':'discord.moderator','actor_roblox':'17','actor_name':'RobloxModerator','target_name':'Target','target_roblox':'18','occurred_at':1700000000,'reason':'Reason','completed_at':1700000001,'duration_mode':'days','duration_days':2,'source_channel':str(CID),'source_message':'111'}
        value=json.dumps(case_menu.card(row).to_components())
        self.assertIn('Discord: @discord.moderator',value);self.assertIn('Roblox: [@RobloxModerator]',value)

    async def test_case_snapshot_uses_real_discord_username(self):
        await self.save();config={**case_menu_store.DEFAULTS,'enabled':True,'channel_id':str(CID)}
        guild=NS(get_member=lambda _:NS(name='real.discord.username'))
        await case_menu_store.import_events(GID,CID,111,1700000000,[{'action':'Banned a player','actor_roblox':'17','actor_name':'RobloxModerator'}],config,guild=guild)
        self.assertEqual((await case_menu_store.entries(GID))['items'][0]['actor_discord_name'],'real.discord.username')

    async def test_settings_do_not_accept_premium_or_beta_flags(self):
        with self.assertRaises(ValueError):routes.Settings(premium=True)
        with self.assertRaises(ValueError):routes.Settings(beta=True)

    async def test_custom_worker_scope_and_pending_queue_are_guild_bound(self):
        from api.custom_bot_routing import CustomBotRoutingMiddleware
        from utils import custom_bots
        from starlette.responses import JSONResponse
        import httpx
        async def app(scope,receive,send):await JSONResponse({'ok':True})(scope,receive,send)
        with patch.object(custom_bots,'WORKER',True),patch.object(custom_bots,'WORKER_GUILD',GID):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=CustomBotRoutingMiddleware(app)),base_url='http://fixture') as client:
                self.assertEqual((await client.get(f'/api/v1/nicknames/{GID}')).status_code,200)
                self.assertEqual((await client.get(f'/api/v1/nicknames/{GID+1}')).status_code,403)
        self.assertEqual(await store.pending([GID+1]),[])
        self.assertEqual(await store.pending([GID]),[GID])
        self.assertEqual(await store.pending([]),[])

    async def test_lookup_timeout_includes_waiting_for_a_free_slot(self):
        service._lookups=asyncio.Semaphore(0)
        original=asyncio.timeout
        started=asyncio.get_running_loop().time()
        with patch.object(service.asyncio,'timeout',side_effect=lambda seconds:original(0.02 if seconds==15 else seconds)):
            with self.assertRaises(TimeoutError):await asyncio.wait_for(service.lookup('RobloxModerator'),1)
        self.assertLess(asyncio.get_running_loop().time()-started,0.5)
