"""Real SQLite/V2, mocked Discord; no credentials, DMs or live server writes."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BOT))
for name,directory in (("utils","utils"),("api","api"),("api.routes","api/routes"),("cogs","cogs"),("cogs.commands","cogs/commands")):
    if name not in sys.modules:
        package=types.ModuleType(name);package.__path__=[str(BOT/directory)];sys.modules[name]=package

import discord
import httpx
from fastapi import FastAPI, Request
from api.dependencies import get_bot
from api.routes import absences as routes
from cogs.commands.absences import Absences, AbsenceForm
from utils import absence_store as store, absence_views as views, application_emojis, guild_locale

GID, OTHER, UID, ADMIN, CHANNEL, MESSAGE = 1558791919444697191,1562053460227137537,1033826242270609449,1303627964734246944,1562841979165876295,1562841979165876296


class AbsenceTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.enterContext(patch.object(store,"DB_PATH",self.temp.name+"/absences.db"))
        self.enterContext(patch.object(application_emojis,"_cache",return_value={}))
        self.premium=self.enterContext(patch.object(views,"can_hide_banner",AsyncMock(return_value=False)))
        self.enterContext(patch.dict(guild_locale._languages,{GID:"de",OTHER:"en"}))
        self.user=types.SimpleNamespace(id=UID,bot=False,display_name="Alex",send=AsyncMock(),guild_permissions=discord.Permissions.none())
        self.message=types.SimpleNamespace(id=MESSAGE,edit=AsyncMock(),delete=AsyncMock())
        self.message.edit.return_value=self.message
        self.messages={MESSAGE:self.message}
        def partial(mid):
            if mid not in self.messages:
                message=types.SimpleNamespace(id=mid,edit=AsyncMock(),delete=AsyncMock())
                message.edit.return_value=message;self.messages[mid]=message
            return self.messages[mid]
        perms=types.SimpleNamespace(view_channel=True,send_messages=True,attach_files=True,embed_links=True)
        self.channel=types.SimpleNamespace(id=CHANNEL,name="abmeldung",permissions_for=lambda _:perms,get_partial_message=partial,send=AsyncMock(return_value=self.message))
        self.guild=types.SimpleNamespace(id=GID,name="Test server",owner_id=ADMIN,me=object(),text_channels=[self.channel],get_channel=lambda cid:self.channel if cid==CHANNEL else None,get_member=lambda uid:self.user if uid==UID else None,fetch_member=AsyncMock())
        self.bot=types.SimpleNamespace(user=types.SimpleNamespace(id=999),get_guild=lambda gid:self.guild if gid==GID else None,get_user=lambda uid:self.user,fetch_user=AsyncMock(),add_view=lambda _:None)
        self.cog=Absences(self.bot);self.cog.owns=lambda gid:gid==GID
        self.bot.get_cog=lambda name:self.cog if name=="Absences" else None
        self.addCleanup(self.cog.persistent.stop)
        self.config=store.DEFAULTS|{"enabled":True,"channel_id":str(CHANNEL)}
        await store.save_settings(GID,self.config,ADMIN)
        operation,_=await store.reserve_panel(GID)
        await store.finish_panel(GID,operation,ADMIN,channel_id=CHANNEL,message_id=MESSAGE)
        await self.cog.load(GID)
        app=FastAPI();app.include_router(routes.router,prefix="/absences");app.dependency_overrides[get_bot]=lambda:self.bot
        self.app=app
        self.client=httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://test")
        self.addAsyncCleanup(self.client.aclose)

    def interaction(self):
        response=types.SimpleNamespace(is_done=lambda:False,send_message=AsyncMock(),send_modal=AsyncMock(),defer=AsyncMock())
        return types.SimpleNamespace(guild_id=GID,guild=self.guild,user=self.user,message=self.message,channel_id=CHANNEL,response=response,followup=types.SimpleNamespace(send=AsyncMock()))

    async def start(self,**kwargs):
        return await store.start(GID,kwargs.pop("user_id",UID),"Alex",kwargs.pop("reason","Holiday"),kwargs.pop("duration","2d"),**kwargs)

    def test_duration_units_and_bounds(self):
        for text,expected in (("2d",172800),("3 Stunden",10800),("1w 2d",777600),("1 hour 30 minutes",5400),("365 days",31536000),("1m",60)):
            self.assertEqual(store.duration_seconds(text),expected)
        for text in ("2","-2d","2.5d","tomorrow","0m","366d","2d garbage","1m<script>","1 day;2 hours",""):
            with self.subTest(text=text),self.assertRaisesRegex(store.Conflict,"invalid_duration"):store.duration_seconds(text)

    async def test_four_prompt_combinations_and_ignored_disabled_fields(self):
        for reason in (False,True):
            for duration in (False,True):
                await store.save_settings(GID,self.config|{"ask_reason":reason,"ask_duration":duration},ADMIN)
                form=AbsenceForm(self.cog,self.interaction(),self.config|{"ask_reason":reason,"ask_duration":duration})
                self.assertEqual(len(form.children),int(reason)+int(duration))
                row=await self.start(reason="My reason",duration="1h" if duration else "do not save this")
                self.assertEqual(row["reason"],"My reason" if reason else "")
                self.assertEqual(row["ends_at"] is not None,duration)
                await store.end(GID,UID,user_id=UID)
                form.stop()

    async def test_concurrent_double_click_and_cross_server_isolation(self):
        results=await asyncio.gather(self.start(),self.start(),return_exceptions=True)
        self.assertEqual(sum(isinstance(r,store.Conflict) for r in results),1)
        row=next(r for r in results if isinstance(r,dict))
        with self.assertRaises(store.Conflict):await store.end(OTHER,ADMIN,entry_id=row["id"])
        data=await store.overview(OTHER)
        self.assertEqual((data["stats"]["active"],data["entries"],data["audit"],data["delivery"]),(0,[],[],[]))
        await store.end(GID,UID,user_id=UID)
        with self.assertRaisesRegex(store.Conflict,"not_active"):await store.end(GID,UID,user_id=UID)

    async def test_expiry_is_live_and_releases_unique_slot_after_restart(self):
        with patch.object(store.time,"time",return_value=100000):row=await self.start(duration="1m")
        store._initialized.discard(store.DB_PATH)
        with patch.object(store.time,"time",return_value=100061):
            before=await store.overview(GID)
            self.assertEqual(before["stats"]["active"],0)
            self.assertEqual(before["entries"][0]["display_state"],"expired")
            self.assertEqual(await store.expire(GID),1)
            self.assertEqual(await store.expire(GID),0)
            await self.start()
        data=await store.overview(GID)
        self.assertEqual(data["stats"]["total"],2)
        self.assertEqual(sum(r["action"]=="expired" for r in data["audit"]),1)
        self.assertEqual(data["users"][0]["count"],2)

    async def test_optional_time_remains_until_return_and_module_off_allows_return(self):
        await store.save_settings(GID,self.config|{"ask_duration":False,"ask_reason":False},ADMIN)
        row=await self.start(duration="",reason="secret ignored")
        self.assertIsNone(row["ends_at"])
        await store.save_settings(GID,self.config|{"enabled":False},ADMIN)
        with self.assertRaisesRegex(store.Conflict,"disabled"):await self.start(user_id=ADMIN)
        ended=await store.end(GID,UID,user_id=UID)
        self.assertEqual(ended["state"],"returned")

    async def test_stale_panel_and_changed_settings_cannot_submit(self):
        with self.assertRaisesRegex(store.Conflict,"old_panel"):
            await self.start(panel_message=MESSAGE+1,panel_channel=CHANNEL)
        await store.save_settings(GID,self.config|{"channel_id":str(CHANNEL+1)},ADMIN)
        with self.assertRaisesRegex(store.Conflict,"old_panel"):
            await self.start(panel_message=MESSAGE,panel_channel=CHANNEL)
        await store.save_settings(GID,self.config,ADMIN)
        with self.assertRaisesRegex(store.Conflict,"reason_required"):await self.start(reason=" ")

    async def test_search_literal_wildcards_pagination_and_statistics(self):
        for i in range(27):await self.start(user_id=UID+i,reason="reason")
        data=await store.overview(GID)
        self.assertEqual((data["entries_total"],len(data["entries"]),len(data["active"])),(27,25,27))
        self.assertEqual(len((await store.overview(GID,offset=25))["entries"]),2)
        self.assertEqual((await store.overview(GID,query="%"))["entries_total"],0)
        self.assertEqual((await store.overview(GID,query=str(UID)))["entries_total"],1)

    async def test_rate_limit(self):
        for _ in range(10):await self.start();await store.end(GID,UID,user_id=UID)
        with self.assertRaisesRegex(store.Conflict,"rate_limit"):await self.start()

    async def test_dm_block_does_not_rollback_and_restart_claim_is_once(self):
        await self.start()
        self.user.send.side_effect=discord.Forbidden(types.SimpleNamespace(status=403,reason="Forbidden"),"DM blocked")
        await asyncio.gather(self.cog.deliver(GID),self.cog.deliver(GID))
        self.assertEqual(self.user.send.await_count,1)
        data=await store.overview(GID)
        self.assertEqual(data["stats"]["active"],1)
        self.assertEqual(data["delivery"][0]["detail"],"dm_blocked")
        await store.end(GID,UID,user_id=UID)
        self.user.send.side_effect=TimeoutError()
        await self.cog.deliver(GID)
        self.assertEqual((await store.overview(GID))["delivery"][0]["status"],"unknown")

    async def test_abandoned_claim_becomes_unknown_without_duplicate(self):
        await self.start()
        claimed=await store.claim_notifications(GID)
        self.assertEqual(len(claimed),1)
        with patch.object(store.time,"time",return_value=claimed[0]["created_at"]+121):
            self.assertEqual(await store.claim_notifications(GID),[])
        self.assertEqual((await store.overview(GID))["delivery"][0]["status"],"unknown")

    async def test_persistent_v2_panel_and_localized_dm_preserve_user_reason(self):
        for language in ("en","de"):
            panel=views.AbsencePanel(self.cog,self.config,language,banner=True)
            self.assertTrue(panel.is_persistent())
            payload=panel.to_components()
            self.assertEqual(payload[0]["type"],17)
            self.assertIn("attachment://support-footer.gif",json.dumps(payload))
            self.assertIn("Abmelden" if language=="de" else "Mark absent",json.dumps(payload))
            self.assertTrue(panel._university_dm_custom_copy)
            panel.stop()
        self.assertTrue(views.FOOTER.is_file())
        row=await self.start(reason="My reason <:custom:123456789012345678> @everyone")
        dm=views.confirmation(row,self.guild.name,"de")
        payload=json.dumps(dm.to_components())
        self.assertIn("Du bist abgemeldet",payload)
        self.assertIn("<:custom:123456789012345678>",payload)
        self.assertNotIn("@everyone",payload)
        self.assertNotIn("support-footer",payload)
        dm.stop()

    async def test_cold_panel_click_responds_without_waiting_for_storage(self):
        self.cog.cached.clear()
        blocked=asyncio.Event()
        async def load_blocked(_): await blocked.wait()
        with patch.object(self.cog,"load",AsyncMock(side_effect=load_blocked)):
            interaction=self.interaction()
            await asyncio.wait_for(self.cog.panel_action(interaction,"start"),.1)
            interaction.response.send_message.assert_awaited_once()
        self.cog.cog_unload()

    async def test_modal_dispatch_and_no_prompt_immediate_path(self):
        interaction=self.interaction()
        await self.cog.panel_action(interaction,"start")
        self.assertIsInstance(interaction.response.send_modal.call_args.args[0],AbsenceForm)
        interaction.response.send_modal.call_args.args[0].stop()
        await store.save_settings(GID,self.config|{"ask_duration":False,"ask_reason":False},ADMIN)
        await self.cog.load(GID)
        interaction=self.interaction()
        await self.cog.panel_action(interaction,"start")
        interaction.response.defer.assert_awaited_once()
        self.assertEqual((await store.overview(GID))["stats"]["active"],1)

    async def test_premium_guard_publish_update_and_expiry_restores_footer(self):
        headers={"X-Firewall-Actor":str(ADMIN)}
        self.assertEqual((await self.client.put(f"/absences/{GID}",json=self.config|{"show_banner":False},headers=headers)).status_code,403)
        self.premium.return_value=True
        result=await self.client.put(f"/absences/{GID}",json=self.config|{"show_banner":False},headers=headers)
        self.assertEqual(result.status_code,200)
        self.assertFalse(result.json()["banner_effective"])
        await self.cog.publish(self.guild,ADMIN)
        self.assertEqual(self.message.edit.call_args.kwargs["attachments"],[])
        self.premium.return_value=False
        await self.cog.publish(self.guild,"system",automatic=True)
        self.assertEqual(len(self.message.edit.call_args.kwargs["attachments"]),1)
        self.assertIn("support-footer.gif",json.dumps(self.message.edit.call_args.kwargs["view"].to_components()))

    async def test_publication_reservation_and_uncertain_send_keep_old_identity(self):
        operation,_=await store.reserve_panel(GID)
        with self.assertRaisesRegex(store.Conflict,"publishing"):await store.reserve_panel(GID)
        await store.finish_panel(GID,operation,ADMIN,status="error")
        self.message.edit.side_effect=TimeoutError()
        with self.assertRaises(TimeoutError):await self.cog.publish(self.guild,ADMIN)
        result=await store.panel(GID)
        self.assertEqual((result["status"],result["message_id"]),("uncertain",str(MESSAGE)))

    async def test_banner_revision_refreshes_existing_panel_without_duplicate_message(self):
        from utils import advertising_banner
        await self.cog.publish(self.guild, "system", automatic=True)
        self.message.edit.reset_mock()
        await self.cog.publish(self.guild, "system", automatic=True)
        self.message.edit.assert_not_awaited()
        with patch.object(advertising_banner, "REVISION", "new-artwork"):
            await self.cog.publish(self.guild, "system", automatic=True)
            self.message.edit.assert_awaited_once()
            self.assertEqual(len(self.message.edit.call_args.kwargs["attachments"]), 1)
        self.channel.send.assert_not_awaited()

    async def test_api_management_ownership_body_spoofing_and_duration_flags(self):
        path=f"/absences/{GID}"
        self.assertEqual((await self.client.get(path)).status_code,401)
        self.assertEqual((await self.client.get(path,headers={"X-Firewall-Actor":str(UID)})).status_code,403)
        headers={"X-Firewall-Actor":str(ADMIN)}
        response=await self.client.put(path,json=self.config|{"actor":str(UID),"ask_reason":False},headers=headers)
        self.assertEqual(response.status_code,200)
        self.assertEqual((await store.overview(GID))["audit"][0]["actor_id"],str(ADMIN))
        self.assertEqual((await self.client.put(path,json=self.config|{"ask_reason":"yes"},headers=headers)).status_code,422)
        self.assertEqual((await self.client.put(path,json=self.config|{"channel_id":str(CHANNEL+1)},headers=headers)).status_code,400)
        self.assertEqual((await self.client.get(path,headers=headers)).status_code,200)

    async def test_api_administrator_bit_alone_allows_all_absence_operations(self):
        self.user.guild_permissions=discord.Permissions(administrator=True)
        self.assertFalse(self.user.guild_permissions.manage_guild)
        headers={"X-Firewall-Actor":str(UID)}
        path=f"/absences/{GID}"
        self.assertEqual((await self.client.get(path,headers=headers)).status_code,200)
        saved=await self.client.put(path,json=self.config|{"actor":str(ADMIN)},headers=headers)
        self.assertEqual(saved.status_code,200)
        self.assertEqual((await store.overview(GID))["audit"][0]["actor_id"],str(UID))
        self.assertEqual((await self.client.post(path+"/panel",json={},headers=headers)).status_code,200)
        row=await self.start()
        self.assertEqual((await self.client.post(path+f"/entries/{row['id']}/end",json={},headers=headers)).status_code,200)

    async def test_bot_administrator_never_authorizes_an_unprivileged_user(self):
        self.guild.me=types.SimpleNamespace(guild_permissions=discord.Permissions(administrator=True))
        path=f"/absences/{GID}"
        headers={"X-Firewall-Actor":str(UID)}
        for method,tail in (("GET",""),("PUT",""),("POST","/panel")):
            result=await self.client.request(method,path+tail,headers=headers,
                **({} if method=="GET" else {"json":self.config if method=="PUT" else {}}))
            self.assertEqual(result.status_code,403)
            self.assertIn("Dein angemeldetes Konto benötigt Zugriff",result.json()["detail"])
        self.message.edit.assert_not_awaited()
        self.channel.send.assert_not_awaited()

    async def test_bot_administrator_satisfies_channel_capabilities_without_individual_flags(self):
        self.guild.me=types.SimpleNamespace(guild_permissions=discord.Permissions(administrator=True))
        self.channel.permissions_for=lambda _:discord.Permissions.none()
        self.assertEqual(routes.channels(self.guild),[self.channel])
        self.guild.me.guild_permissions=discord.Permissions.none()
        self.assertEqual(routes.channels(self.guild),[])

    async def test_signed_dashboard_grant_allows_read_write_publish_and_end_without_discord_rights(self):
        from api.trusted_actor import TrustedActorMiddleware
        from utils import signed_claims
        self.assertFalse(self.user.guild_permissions.administrator)
        self.assertFalse(self.user.guild_permissions.manage_guild)
        key="Synthetic-Absence-Actor-key-W8v2kR4nL9pD5xQ1tM7cA0s6"
        with patch.dict(os.environ,{"INTERNAL_ACTOR_SECRET":key}):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=TrustedActorMiddleware(self.app)),base_url="http://test") as client:
                async def call(method,tail="",payload=None):
                    path=f"/absences/{GID}"+tail
                    body=json.dumps(payload).encode() if payload is not None else b""
                    token=signed_claims.issue("INTERNAL_ACTOR_SECRET","cloudtix:actor:v1",{
                        "actor":str(UID),"service":"bff","method":method,"path":path,"query":"",
                        "headers":{"x-dashboard-guild-access":str(GID)},"body":hashlib.sha256(body).hexdigest()})
                    return await client.request(method,path,content=body,headers={"content-type":"application/json",
                        "x-cloudtix-actor":token,"x-firewall-actor":str(ADMIN),"x-dashboard-guild-access":str(OTHER)})
                self.assertEqual((await call("GET")).status_code,200)
                self.assertEqual((await call("PUT",payload=self.config|{"actor":str(ADMIN)})).status_code,200)
                self.assertEqual((await store.overview(GID))["audit"][0]["actor_id"],str(UID))
                self.assertEqual((await call("POST","/panel",{})).status_code,200)
                row=await self.start()
                self.assertEqual((await call("POST",f"/entries/{row['id']}/end",{})).status_code,200)

    async def test_dashboard_grant_requires_valid_signature_exact_guild_path_actor_and_service(self):
        from api.trusted_actor import TrustedActorMiddleware
        from utils import signed_claims
        key="Synthetic-Absence-Actor-key-W8v2kR4nL9pD5xQ1tM7cA0s6"
        path=f"/absences/{GID}"
        with patch.dict(os.environ,{"INTERNAL_ACTOR_SECRET":key}):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=TrustedActorMiddleware(self.app)),base_url="http://test") as client:
                claim={"actor":str(UID),"service":"bff","method":"GET","path":path,"query":"",
                    "headers":{"x-dashboard-guild-access":str(GID)},"body":hashlib.sha256(b"").hexdigest()}
                def signed(**changes):
                    return signed_claims.issue("INTERNAL_ACTOR_SECRET","cloudtix:actor:v1",claim|changes)
                for token,status in ((None,401),(signed(headers={}),403),
                        (signed(headers={"x-dashboard-guild-access":str(OTHER)}),403),
                        (signed(path=f"/absences/{OTHER}"),401),(signed(service="public"),401),
                        (signed(method="POST"),401)):
                    headers={"x-firewall-actor":str(ADMIN),"x-dashboard-guild-access":str(GID)}
                    if token:headers["x-cloudtix-actor"]=token
                    self.assertEqual((await client.get(path,headers=headers)).status_code,status)
                token=signed()
                self.assertEqual((await client.get(path+"?actor="+str(ADMIN),headers={"x-cloudtix-actor":token})).status_code,401)
                with patch.object(signed_claims.time,"time",return_value=signed_claims.time.time()-60):expired=signed()
                self.assertEqual((await client.get(path,headers={"x-cloudtix-actor":expired})).status_code,401)
        self.channel.send.assert_not_awaited()

    async def test_absence_grant_never_changes_shared_rp_authorization(self):
        from api.trusted_actor import TrustedActorMiddleware
        from utils import signed_claims
        async def shared_route(request:Request):
            await routes.authorize(self.bot,GID,request)
            return {"allowed":True}
        path=f"/rp-assistant/{GID}"
        self.app.add_api_route(path,shared_route,methods=["GET"])
        with patch.dict(os.environ,{"INTERNAL_ACTOR_SECRET":"Synthetic-Absence-Actor-key-W8v2kR4nL9pD5xQ1tM7cA0s6"}):
            token=signed_claims.issue("INTERNAL_ACTOR_SECRET","cloudtix:actor:v1",{
                "actor":str(UID),"service":"bff","method":"GET","path":path,"query":"",
                "headers":{"x-dashboard-guild-access":str(GID)},"body":hashlib.sha256(b"").hexdigest()})
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=TrustedActorMiddleware(self.app)),base_url="http://test") as client:
                self.assertEqual((await client.get(path,headers={"x-cloudtix-actor":token})).status_code,403)

    async def test_modal_submission_private_reason_and_return_button(self):
        form=AbsenceForm(self.cog,self.interaction(),self.config)
        form.reason=types.SimpleNamespace(value="Privater Grund <:custom:123456789012345678>")
        form.duration=types.SimpleNamespace(value="2 Stunden")
        interaction=self.interaction()
        await form.on_submit(interaction)
        form.stop()
        self.assertEqual(self.user.send.await_count,1)
        self.assertIn("Privater Grund",json.dumps(self.user.send.call_args.kwargs["view"].to_components()))
        self.assertTrue(interaction.followup.send.call_args.kwargs["ephemeral"])
        await self.cog.panel_action(self.interaction(),"back")
        self.assertEqual((await store.overview(GID))["stats"]["active"],0)
        self.assertEqual(self.user.send.await_count,2)

    async def test_deleted_panel_is_not_republished_automatically(self):
        self.message.edit.side_effect=discord.NotFound(types.SimpleNamespace(status=404,reason="Not found"),"Deleted")
        await self.cog.publish(self.guild,"system",automatic=True)
        self.assertEqual((await store.panel(GID))["status"],"missing")
        self.channel.send.assert_not_awaited()
        await self.cog.publish(self.guild,ADMIN)
        self.channel.send.assert_awaited_once()

    async def test_delivery_runs_only_for_the_server_owned_by_this_bot(self):
        await self.start()
        self.cog.owns=lambda _:False
        await self.cog.deliver(GID)
        self.user.send.assert_not_awaited()
        self.assertEqual((await store.overview(GID))["delivery"][0]["status"],"pending")

    async def test_server_language_context_keeps_custom_absence_copy_exact(self):
        from api.guild_language import GuildLanguageMiddleware
        routing=types.ModuleType("api.custom_bot_routing");routing.GUILD_SCOPES={"absences"}
        app=FastAPI()
        @app.get("/absences/{gid}")
        async def authored(gid:int):return {"panel_title":"Abmelden","panel_text":"Welcome","context":guild_locale.current_guild()}
        with patch.dict(sys.modules,{"api.custom_bot_routing":routing}):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=GuildLanguageMiddleware(app)),base_url="http://test") as client:
                result=await client.get(f"/absences/{GID}")
        self.assertEqual(result.json(),{"panel_title":"Abmelden","panel_text":"Welcome","context":GID})

    async def test_changed_channel_disables_old_starts_without_auto_publishing(self):
        other=types.SimpleNamespace(id=CHANNEL+1,name="other",send=AsyncMock(return_value=types.SimpleNamespace(id=MESSAGE+1)))
        self.guild.get_channel=lambda cid:self.channel if cid==CHANNEL else other if cid==CHANNEL+1 else None
        await store.save_settings(GID,self.config|{"channel_id":str(CHANNEL+1)},ADMIN)
        await self.cog.publish(self.guild,"system",automatic=True)
        other.send.assert_not_awaited()
        buttons=[c for c in self.message.edit.call_args.kwargs["view"].walk_children() if isinstance(c,discord.ui.Button)]
        self.assertTrue(buttons[0].disabled)
        self.assertFalse(buttons[1].disabled)
        self.assertEqual((await store.panel(GID))["channel_id"],str(CHANNEL))
        await self.cog.publish(self.guild,ADMIN)
        other.send.assert_awaited_once()
        self.assertEqual((await store.panel(GID))["channel_id"],str(CHANNEL+1))

    async def test_interrupted_publication_becomes_visible_without_auto_resend(self):
        operation,_=await store.reserve_panel(GID)
        with patch.object(store.time,"time",return_value=store.time.time()+61):
            await store.runtime_state()
        self.assertEqual((await store.panel(GID))["status"],"uncertain")
        await self.cog.publish(self.guild,"system",automatic=True)
        self.channel.send.assert_not_awaited()

    async def test_idle_runtime_poll_uses_no_write_transaction(self):
        from contextlib import asynccontextmanager
        await store.settings(GID)  # initialize schema before measuring
        statements = []
        original = store.connection
        @asynccontextmanager
        async def traced():
            async with original() as db:
                await db.set_trace_callback(statements.append)
                yield db
        with patch.object(store, 'connection', traced):
            await store.runtime_state()
        self.assertTrue(statements)
        self.assertFalse(any(sql.lstrip().upper().startswith(('BEGIN', 'UPDATE', 'DELETE', 'INSERT')) for sql in statements), statements)

    async def test_runtime_poll_cleans_only_expired_aliases(self):
        async with store.connection() as db:
            await db.executemany('INSERT INTO absence_panel_aliases VALUES(?,?,?,?)',
                                 [(str(GID),'old','channel',100), (str(GID),'fresh','channel',999)])
            await db.commit()
        with patch.object(store.time, 'time', return_value=1000):
            await store.runtime_state()
        async with store.connection() as db:
            aliases = await (await db.execute('SELECT message_id FROM absence_panel_aliases')).fetchall()
        self.assertEqual([row[0] for row in aliases], ['fresh'])

    async def test_restarted_maintenance_finishes_overdue_absence_and_sends_dm(self):
        with patch.object(store.time,"time",return_value=100000):await self.start(duration="1m")
        self.cog.cached.clear();store._initialized.discard(store.DB_PATH)
        with patch.object(store.time,"time",return_value=100061):await self.cog.maintain()
        data=await store.overview(GID)
        self.assertEqual(data["stats"]["active"],0)
        self.assertEqual(data["entries"][0]["ended_at"],100060)
        self.assertEqual(self.user.send.await_count,2)
        self.assertIn("Deine Abmeldung ist abgelaufen",json.dumps(self.user.send.call_args.kwargs["view"].to_components()))



    async def enable_chat(self,**kwargs):
        self.premium.return_value=True
        self.config=self.config|{'log_in_chat':True}|kwargs
        await store.save_settings(GID,self.config,ADMIN);await self.cog.load(GID)
        self.events=[]
        async def send(**kwargs):
            self.events.append(('send',kwargs))
            message=self.channel.get_partial_message(MESSAGE+len(self.events))
            return message
        self.channel.send.side_effect=send
        self.message.delete.side_effect=lambda:self.events.append(('delete',MESSAGE))

    async def chat_start(self,**kwargs):
        return await self.start(chat_eligible=True,panel_message=MESSAGE,panel_channel=CHANNEL,**kwargs)

    async def test_chat_log_setting_is_premium_only_and_can_be_disabled_after_expiry(self):
        headers={'X-Firewall-Actor':str(ADMIN)}
        response=await self.client.put(f'/absences/{GID}',headers=headers,json=self.config|{'log_in_chat':True})
        self.assertEqual(response.status_code,403)
        await self.enable_chat()
        response=await self.client.put(f'/absences/{GID}',headers=headers,json=self.config)
        self.assertEqual(response.status_code,200)
        self.assertTrue(response.json()['chat_log_effective'])
        self.premium.return_value=False
        response=await self.client.get(f'/absences/{GID}',headers=headers)
        self.assertFalse(response.json()['chat_log_effective'])
        response=await self.client.put(f'/absences/{GID}',headers=headers,json=self.config|{'log_in_chat':False})
        self.assertEqual(response.status_code,200)

    async def test_no_retroactive_chat_posts_and_runtime_entitlement_is_required(self):
        await self.start()
        await self.enable_chat()
        await self.cog.deliver_chat(GID)
        self.channel.send.assert_not_awaited()
        await store.end(GID,UID,user_id=UID)
        await self.start(chat_eligible=False)
        self.assertEqual((await store.overview(GID))['chat_delivery'],[])
        self.premium.return_value=False
        await store.end(GID,UID,user_id=UID)
        await self.cog.start(self.interaction(),'Private reason','2d',MESSAGE,CHANNEL)
        self.assertEqual((await store.overview(GID))['chat_delivery'],[])

    async def test_chat_log_post_then_panel_then_old_panel_deletion_preserves_log(self):
        await self.enable_chat(show_banner=False)
        row=await self.chat_start(reason='Holiday <:custom:123456789012345678> @everyone')
        result=await self.cog.deliver_chat(GID)
        self.assertEqual(result,[(row['id'],'sent')])
        self.assertEqual([e[0] for e in self.events],['send','send','delete'])
        log=self.events[0][1];panel=self.events[1][1]
        payload=json.dumps(log['view'].to_components(),ensure_ascii=False)
        self.assertIn('Abmeldung erfasst',payload);self.assertIn(str(UID),payload)
        self.assertIn('Holiday',payload);self.assertIn('2d',payload)
        self.assertIn('<:custom:123456789012345678>',payload);self.assertNotIn('@everyone',payload)
        self.assertEqual(log['view'].to_components()[0]['type'],17)
        self.assertEqual(log['allowed_mentions'].to_dict()['parse'],[])
        self.assertNotIn('file',panel)
        current=await store.panel(GID)
        self.assertEqual(current['message_id'],str(MESSAGE+2))
        self.messages[MESSAGE+1].delete.assert_not_awaited()
        self.assertEqual((await store.overview(GID))['chat_delivery'][0]['message_id'],str(MESSAGE+1))
        await self.cog.deliver_chat(GID)
        self.assertEqual(self.channel.send.await_count,2)

    async def test_simultaneous_chat_deliveries_and_panel_refresh_do_not_duplicate(self):
        await self.enable_chat()
        await self.chat_start();await self.chat_start(user_id=ADMIN)
        await asyncio.gather(self.cog.deliver_chat(GID),self.cog.deliver_chat(GID),self.cog.publish(self.guild,'system',automatic=True))
        self.assertEqual(self.channel.send.await_count,4)
        rows=(await store.overview(GID))['chat_delivery']
        self.assertEqual([r['status'] for r in rows],['sent','sent'])
        self.assertEqual((await store.panel(GID))['message_id'],str(MESSAGE+5))
        self.messages[MESSAGE+1].delete.assert_not_awaited()
        self.messages[MESSAGE+4].delete.assert_not_awaited()

    async def test_open_modal_survives_rotation_but_old_buttons_and_expired_aliases_do_not(self):
        await self.enable_chat()
        form=AbsenceForm(self.cog,self.interaction(),self.config)
        await self.chat_start(user_id=ADMIN)
        await self.cog.deliver_chat(GID)
        old=self.interaction();await self.cog.panel_action(old,'start')
        old.response.send_modal.assert_not_awaited()
        form.reason=types.SimpleNamespace(value='From open modal');form.duration=types.SimpleNamespace(value='1h')
        await form.on_submit(self.interaction());form.stop()
        self.assertEqual((await store.overview(GID))['stats']['active'],2)
        await store.end(GID,UID,user_id=UID)
        with patch.object(store.time,'time',return_value=store.time.time()+601),self.assertRaisesRegex(store.Conflict,'old_panel'):
            await self.chat_start()
        with self.assertRaisesRegex(store.Conflict,'old_panel'):
            await self.start(panel_message=MESSAGE,panel_channel=CHANNEL+1)

    async def test_log_timeout_is_unknown_without_retry_and_leaves_old_panel(self):
        await self.enable_chat();await self.chat_start()
        self.channel.send.side_effect=TimeoutError()
        await self.cog.deliver_chat(GID);await self.cog.deliver_chat(GID)
        self.assertEqual(self.channel.send.await_count,1)
        data=await store.overview(GID)
        self.assertEqual(data['chat_delivery'][0]['status'],'unknown')
        self.assertEqual((data['panel']['message_id'],data['panel']['status']),(str(MESSAGE),'ready'))
        self.message.delete.assert_not_awaited()
        self.assertEqual(data['stats']['active'],1)

    async def test_panel_timeout_does_not_delete_old_panel_or_repeat_the_log(self):
        await self.enable_chat();await self.chat_start()
        log=self.channel.get_partial_message(MESSAGE+1)
        self.channel.send.side_effect=[log,TimeoutError()]
        await self.cog.deliver_chat(GID);await self.cog.deliver_chat(GID)
        data=await store.overview(GID)
        self.assertEqual(self.channel.send.await_count,2)
        self.assertEqual((data['chat_delivery'][0]['status'],data['panel']['status']),('unknown','uncertain'))
        self.message.delete.assert_not_awaited();log.delete.assert_not_awaited()
        await self.cog.publish(self.guild,'system',automatic=True)
        self.assertEqual(self.channel.send.await_count,2)

    async def test_confirmed_panel_rejection_retries_only_panel_after_restart(self):
        await self.enable_chat();await self.chat_start()
        log=self.channel.get_partial_message(MESSAGE+1)
        self.channel.send.side_effect=[log,discord.Forbidden(types.SimpleNamespace(status=403,reason='Forbidden'),'missing permission')]
        await self.cog.deliver_chat(GID)
        self.assertEqual((await store.overview(GID))['chat_delivery'][0]['status'],'posted')
        self.cog.cached.clear();store._initialized.discard(store.DB_PATH)
        self.channel.send.side_effect=None;self.channel.send.return_value=self.channel.get_partial_message(MESSAGE+2)
        await self.cog.deliver_chat(GID)
        self.assertEqual(self.channel.send.await_count,3)
        self.assertIsInstance(self.channel.send.await_args.kwargs['view'],views.AbsencePanel)
        self.assertEqual((await store.overview(GID))['chat_delivery'][0]['status'],'sent')
        log.delete.assert_not_awaited()

    async def test_pending_publication_is_skipped_if_premium_settings_or_channel_changed(self):
        await self.enable_chat();await self.chat_start()
        self.premium.return_value=False
        await self.cog.deliver_chat(GID)
        self.channel.send.assert_not_awaited()
        self.assertEqual((await store.overview(GID))['chat_delivery'][0]['status'],'skipped')
        self.premium.return_value=True
        await self.chat_start(user_id=ADMIN)
        await store.save_settings(GID,self.config|{'channel_id':str(CHANNEL+1)},ADMIN)
        await self.cog.deliver_chat(GID)
        self.channel.send.assert_not_awaited()
        self.assertTrue(all(r['status']=='skipped' for r in (await store.overview(GID))['chat_delivery']))

    async def test_runtime_chat_posts_even_when_dm_is_blocked_and_default_panel_warns(self):
        await self.enable_chat()
        self.user.send.side_effect=discord.Forbidden(types.SimpleNamespace(status=403,reason='Forbidden'),'DM blocked')
        await self.cog.start(self.interaction(),'Holiday','2d',MESSAGE,CHANNEL)
        data=await store.overview(GID)
        self.assertEqual((data['stats']['active'],data['delivery'][0]['status'],data['chat_delivery'][0]['status']),(1,'failed','sent'))
        for language in ('de','en'):
            panel=views.AbsencePanel(self.cog,self.config,language,banner=False)
            text=json.dumps(panel.to_components(),ensure_ascii=False);panel.stop()
            self.assertIn('Chat-Log aktiv' if language=='de' else 'Chat log enabled',text)
            self.assertIn('Grund und Dauer' if language=='de' else 'reason and duration',text)
            form=AbsenceForm(self.cog,self.interaction(),self.config)
            self.assertIn('sichtbar',form.reason.label);form.stop()
        self.premium.return_value=False
        await self.cog.publish(self.guild,'system',automatic=True)
        text=json.dumps(self.messages[int((await store.panel(GID))['message_id'])].edit.await_args.kwargs['view'].to_components())
        self.assertNotIn('Chat-Log aktiv',text)

    async def test_public_log_is_localized_and_contains_custom_application_emoji(self):
        row=await self.start()
        icons={key:f'<:icon:12345678901234567{n}>' for n,key in enumerate(views.symbols())}
        with patch.object(views,'symbols',return_value=icons):
            for language in ('de','en'):
                view=views.chat_log(row,language);text=json.dumps(view.to_components(),ensure_ascii=False);view.stop()
                self.assertIn('Abmeldung erfasst' if language=='de' else 'Absence recorded',text)
                self.assertIn(icons['person'],text);self.assertIn(icons['clock'],text)
                self.assertNotIn('support-footer',text)

    async def test_missing_duration_and_reason_have_clean_fallback_and_no_private_details(self):
        await self.enable_chat(ask_duration=False,ask_reason=False)
        row=await self.chat_start(reason='DO NOT SAVE',duration='DO NOT SAVE')
        view=views.chat_log(row,'en');text=json.dumps(view.to_components());view.stop()
        self.assertIn('Until marked back',text);self.assertNotIn('DO NOT SAVE',text)
        self.assertNotIn('Reason',text)

    async def test_abandoned_public_claim_is_not_resent_and_appears_in_runtime_work(self):
        await self.enable_chat();row=await self.chat_start()
        self.assertIn(GID,(await store.runtime_state())[1])
        claimed=await store.claim_chat_log(GID);self.assertEqual(claimed['entry_id'],row['id'])
        with patch.object(store.time,'time',return_value=store.time.time()+121):
            self.assertIsNone(await store.claim_chat_log(GID))
        self.assertEqual((await store.overview(GID))['chat_delivery'][0]['status'],'unknown')
        await self.cog.deliver_chat(GID);self.channel.send.assert_not_awaited()

    async def test_other_bot_never_sends_this_guild_chat_logs(self):
        await self.enable_chat();await self.chat_start()
        self.cog.owns=lambda _:False
        await self.cog.deliver_chat(GID)
        self.channel.send.assert_not_awaited()
        self.assertEqual((await store.overview(GID))['chat_delivery'][0]['status'],'pending')


    async def test_form_opened_before_public_logging_was_enabled_stays_private(self):
        form=AbsenceForm(self.cog,self.interaction(),self.config)
        form.reason=types.SimpleNamespace(value='PRIVATE FORM REASON');form.duration=types.SimpleNamespace(value='1h')
        await self.enable_chat()
        await form.on_submit(self.interaction());form.stop()
        self.assertEqual((await store.overview(GID))['chat_delivery'],[])
        self.channel.send.assert_not_awaited()

    async def test_legacy_settings_and_entries_survive_added_chat_tables(self):
        row=await self.start()
        legacy=dict(self.config);legacy.pop('log_in_chat')
        await store.save_settings(GID,legacy,ADMIN)
        async with store.connection() as db:
            await db.execute('DROP TABLE absence_chat_logs');await db.execute('DROP TABLE absence_panel_aliases');await db.commit()
        store._initialized.discard(store.DB_PATH)
        data=await store.overview(GID)
        self.assertEqual(data['entries'][0]['id'],row['id'])
        self.assertFalse(data['settings']['log_in_chat']);self.assertEqual(data['chat_delivery'],[])

    async def test_deleted_old_panel_never_deletes_the_public_log(self):
        await self.enable_chat();await self.chat_start()
        self.message.delete.side_effect=discord.NotFound(types.SimpleNamespace(status=404,reason='Not found'),'Deleted')
        await self.cog.deliver_chat(GID)
        self.assertEqual((await store.overview(GID))['chat_delivery'][0]['status'],'sent')
        self.messages[MESSAGE+1].delete.assert_not_awaited()

    async def test_cleanup_failure_disables_old_buttons_and_is_visible_in_audit(self):
        await self.enable_chat();await self.chat_start()
        denied=discord.Forbidden(types.SimpleNamespace(status=403,reason='Forbidden'),'Denied')
        self.message.delete.side_effect=denied;self.message.edit.side_effect=denied
        await self.cog.deliver_chat(GID)
        data=await store.overview(GID)
        self.assertEqual(data['chat_delivery'][0]['detail'],'old_panel_cleanup_failed')
        self.assertNotEqual(data['panel']['message_id'],str(MESSAGE))
        old=self.interaction();await self.cog.panel_action(old,'start')
        old.response.send_modal.assert_not_awaited()


    async def test_premium_expiry_refreshes_public_notice_even_when_banner_stays_enabled(self):
        await self.enable_chat(show_banner=True)
        await self.cog.publish(self.guild,'system',automatic=True)
        before=self.message.edit.await_count
        self.premium.return_value=False
        await self.cog.publish(self.guild,'system',automatic=True)
        self.assertEqual(self.message.edit.await_count,before+1)
        payload=json.dumps(self.message.edit.await_args.kwargs['view'].to_components())
        self.assertNotIn('Chat-Log aktiv',payload)
        self.assertIn('support-footer.gif',payload)

if __name__=="__main__":unittest.main()
