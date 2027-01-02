from time import monotonic
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from api.routes import dashboard_ai as bridge, extras, guilds, tickets
from utils import ai_dashboard as dashboard


@pytest.fixture
def client(monkeypatch,tmp_path):
    monkeypatch.setenv("DATA_DIR",str(tmp_path))
    async def direct(coro):
        return await coro
    monkeypatch.setattr(bridge,"run_on_bot_loop",direct)
    monkeypatch.setattr(dashboard.feature_audit,"log_action",AsyncMock())
    switches={}
    async def switch(gid,module,value):
        switches[module]=value
    async def read(gid,module):
        return switches.get(module,False)
    monkeypatch.setattr(dashboard.guild_modules,"get_enabled",read)
    monkeypatch.setattr(dashboard.guild_modules,"set_enabled",switch)
    perms=NS(view_channel=True,send_messages=True,add_reactions=True,manage_messages=True,
             manage_guild=True,manage_channels=True)
    channel=NS(name="🎲・𝗖𝗼𝘂𝗻𝘁𝗶𝗻𝗴",id=123456789012345678,permissions_for=lambda m:perms,
               send=AsyncMock(return_value=NS(jump_url="link")))
    guild=NS(id=42,me=NS(guild_permissions=perms),fetch_member=AsyncMock(return_value=NS(id=1,guild_permissions=perms)),
             text_channels=[channel],get_channel=lambda i:channel if i==channel.id else None)
    guild.roles=[]
    guild.channels=[channel]
    channel.category_id=None
    channel.type="text"
    bot=NS(get_guild=lambda i:guild if i==42 else None,get_cog=lambda name:NS(rules_view=lambda data: "card"))
    d=bridge.Device("",monotonic()+3600,("1",42))
    monkeypatch.setattr(bridge,"_devices",{"a"*64:d})
    request=NS(state=NS(trusted_actor={"service":"public"}),headers={"x-firewall-actor":"1","x-dashboard-guild-access":"42"})
    async def call(action,module,**kwargs):
        return await bridge.device_call(request,bridge.DeviceCall(action="dashboard",digest="a"*64,
            args=dict(action=action,**({} if module=="assistant" else {"module":module}),**kwargs)),bot)
    async def approve():
        return await bridge.connection(request,42,dict(action="approve",revision=d.revision),bot)
    return NS(call=call,approve=approve,d=d,channel=channel,perms=perms,guild=guild,bot=bot,request=request)


@pytest.mark.asyncio
async def test_counting_roundtrip(client,monkeypatch):
    data={"42":{"current":76,"high_score":90}}
    monkeypatch.setattr(extras.store,"counting_load",lambda:data)
    monkeypatch.setattr(extras.store,"counting_save_all",lambda updated:None)
    result=await client.call("update","counting",changes=dict(channel="counting",enabled=True,
        require_alternate=True,allow_chat=False,wrong_number_mode="continue"))
    assert result["status"]=="pending" and "enabled" not in data["42"]
    await client.approve()
    saved=await client.call("read","counting")
    assert saved["module_enabled"] and saved["enabled"] and saved["next_number"]==77
    assert saved["require_alternate"] and not saved["allow_chat"] and saved["high_score"]==90
    assert saved["channel"]==str(client.channel.id)
    await client.call("send_rules","counting")
    await client.approve()
    client.channel.send.assert_awaited_once_with(view="card")
    assert data["42"]["current"]==76


@pytest.mark.asyncio
async def test_tickets(client,monkeypatch):
    panel=dict(name="Support",panel_id=3,channel_id=str(client.channel.id),categories=[{"name":"Help"}])
    read=AsyncMock(return_value=dict(open_tickets=7,panels=[panel]))
    send=AsyncMock(return_value={"url":"ok"})
    monkeypatch.setattr(tickets,"get_panels",read)
    monkeypatch.setattr(tickets,"send_panel",send)
    assert (await client.call("read","tickets"))["open_tickets"]==7
    await client.call("send_panel","tickets",panel="Support")
    send.assert_not_awaited()
    await client.approve()
    assert send.await_args.args[:2]==(42,3)
    await client.call("send_panel","tickets")
    panel["channel_id"]=None
    with pytest.raises(HTTPException):
        await client.approve()
    send.assert_awaited_once()


@pytest.mark.asyncio
async def test_welcome_preserves_card(client,monkeypatch):
    cfg=guilds.WelcomeConfig(guild_id=42,welcome_type="embed",channel_id=str(client.channel.id),
        embed_data=guilds.WelcomeEmbedData(title="Hello",description="Before",image="https://example.com/image"))
    monkeypatch.setattr(guilds,"get_guild_welcome",AsyncMock(return_value=cfg))
    patch=AsyncMock(side_effect=lambda gid,update:setattr(cfg,"embed_data",update.embed_data))
    monkeypatch.setattr(guilds,"patch_guild_welcome",patch)
    await client.call("update","welcome",changes={"message":"Welcome {user_name}!"})
    await client.approve()
    arg=patch.await_args.args[1]
    assert arg.embed_data.title=="Hello" and arg.embed_data.image==cfg.embed_data.image
    assert arg.embed_data.description==arg.welcome_message=="Welcome {user_name}!"
    assert "channel_id" not in arg.model_fields_set


@pytest.mark.parametrize("changes",[{"enabled":"false"},{"channel":"unknown"},{"mode":"purge"},
                                   {"actor":"2"},{"current":-1},{"last_user":"123"}])
@pytest.mark.asyncio
async def test_reject_unsafe_fields(client,changes):
    with pytest.raises(HTTPException):
        await client.call("update","counting",changes=changes)
    assert not client.d.pending


@pytest.mark.asyncio
async def test_permission_revoked(client):
    await client.call("update","counting",changes={"enabled":True,"channel":"Counting"})
    client.perms.manage_guild=False
    with pytest.raises(HTTPException) as ex:
        await client.approve()
    assert ex.value.status_code==403


@pytest.mark.asyncio
async def test_public_catalog_and_pairing_boundary(client):
    client.d.owner=None
    catalog=await client.call("catalog","counting")
    assert set(catalog["fields"])==set(dashboard.FIELDS)
    assert catalog["fields"]["counting"]["mode"]==["reset","continue"]
    assert "code" in await client.call("read","tickets")
    assert "code" in await client.call("send_panel","tickets")
    assert not client.d.pending


@pytest.mark.asyncio
async def test_copy_panel_preserves_destination(client, monkeypatch):
    source = dict(name="Original",panel_id=1,channel_id=str(client.channel.id),categories=[],embed_title="Help")
    target = dict(name="Other",panel_id=2,channel_id=None,categories=[],embed_title="Old")
    monkeypatch.setattr(tickets,"get_panels",AsyncMock(return_value=dict(open_tickets=1,panels=[source,target])))
    update = AsyncMock(side_effect=lambda gid,pid,data:target.update(data) or {})
    monkeypatch.setattr(tickets,"update_panel",update)
    await client.call("copy_panel","tickets",source="#counting",panel="Other")
    update.assert_not_awaited()
    await client.approve()
    assert update.await_args.args[:2]==(42,2)
    assert set(update.await_args.args[2])=={"actor","embed_title"}


@pytest.mark.asyncio
async def test_channel_permissions_preserved_and_delete_denied():
    import discord
    from unittest.mock import Mock
    role = Mock(spec=discord.Role)
    role.name,role.managed,role.id="Guests",False,123456789012345679
    role.__lt__=Mock(return_value=True)
    perms=NS(view_channel=True,manage_channels=False,manage_roles=True,manage_guild=True)
    ch=NS(id=123456789012345678,name="lobby",permissions_for=lambda m:perms,
          overwrites_for=lambda t:discord.PermissionOverwrite(send_messages=False),
          set_permissions=AsyncMock(),delete=AsyncMock())
    guild=NS(me=NS(top_role=10),owner_id=1,fetch_member=AsyncMock(return_value=NS(id=1,guild_permissions=perms)),
             text_channels=[ch],voice_channels=[],get_role=lambda i:role)
    bot=NS(get_guild=lambda i:guild)
    d=bridge.Device("",monotonic()+3600,("1",42))
    await bridge._discord_action(bot,d,dict(action="set_access",channel_id=str(ch.id),role=str(role.id),permission="view_channel",access="allow"))
    ow=ch.set_permissions.await_args.kwargs["overwrite"]
    assert ow.view_channel and ow.send_messages is False
    with pytest.raises(HTTPException):
        await bridge._discord_action(bot,d,dict(action="delete_channel",channel_id=str(ch.id)))
    ch.delete.assert_not_awaited()
    guild.id=role.id
    guild.default_role=role
    role.name="@everyone"
    guild.roles=[role,NS(name="Everyone",id=123)]
    perms.send_messages=True
    rid=bridge._access_role(guild,"@everyone")
    assert rid==str(guild.id)
    ch.overwrites_for=lambda t:discord.PermissionOverwrite(add_reactions=False)
    for access,expected in [("deny",False),("inherit",None)]:
        await bridge._discord_action(bot,d,dict(action="set_access",channel_id=str(ch.id),role=rid,
                                               permission="send_messages",access=access))
        overwrite=ch.set_permissions.await_args.kwargs["overwrite"]
        assert overwrite.send_messages is expected and overwrite.add_reactions is False


@pytest.mark.asyncio
async def test_verified_undo_and_conflict(client,monkeypatch):
    cfg=guilds.WelcomeConfig(guild_id=42,welcome_type="embed",channel_id=str(client.channel.id),
        embed_data=guilds.WelcomeEmbedData(title="Hello",description="Before"))
    monkeypatch.setattr(guilds,"get_guild_welcome",AsyncMock(return_value=cfg))
    monkeypatch.setattr(guilds,"patch_guild_welcome",AsyncMock(side_effect=lambda gid,u:setattr(cfg,"embed_data",u.embed_data)))
    await client.call("update","welcome",changes={"message":"After"})
    await client.approve()
    entry=client.d.history[0]
    assert entry["verified"] and entry["undo"]
    await client.call("undo","welcome",id=entry["undo"])
    cfg.embed_data.description="Other"
    with pytest.raises(HTTPException):
        await client.approve()
    assert cfg.embed_data.description=="Other"
    cfg.embed_data.description="After"
    await client.call("undo","welcome",id=entry["undo"])
    await client.approve()
    assert cfg.embed_data.description=="Before" and not entry.get("undo")


@pytest.mark.asyncio
async def test_batch_stops_on_error(client,monkeypatch,tmp_path):
    monkeypatch.setenv("DATA_DIR",str(tmp_path))
    data={"42":{"current":76,"high_score":90,"channel":str(client.channel.id)}}
    monkeypatch.setattr(extras.store,"counting_load",lambda:data)
    monkeypatch.setattr(extras.store,"counting_save_all",lambda updated:None)
    await client.call("steps","counting",steps=[
        dict(action="update",module="counting",changes={"allow_chat":True}),
        dict(action="send_rules",module="counting"),
        dict(action="update",module="counting",changes={"allow_chat":False})])
    client.channel.send.side_effect=HTTPException(403,"Denied")
    with pytest.raises(HTTPException):await client.approve()
    assert [i["result"] for i in reversed(client.d.history)]==["applied","failed","skipped"]
    assert data["42"]["allow_chat"]
    client.d.history.clear()
    assert (await client.call("checkpoint","assistant"))["uncertain"]
    with pytest.raises(HTTPException):await client.call("resume","assistant",resolution="retry")
    await client.call("resume","assistant",resolution="completed")
    await client.approve()
    assert not data["42"]["allow_chat"]
    client.channel.send.assert_awaited_once()


@pytest.mark.asyncio
async def test_compare_and_diagnose(client,monkeypatch):
    guild=NS(id=42,me=NS(),roles=[],get_channel=lambda i:client.channel,
             fetch_member=AsyncMock(return_value=NS(id=1,guild_permissions=client.perms)))
    client.perms.embed_links=False
    panels=[dict(name="A",panel_id=1,channel_id=str(client.channel.id),ticket_questions=[{"label":"Why?"}],categories=[]),
            dict(name="B",panel_id=2,channel_id=None,ticket_questions=[],categories=[])]
    monkeypatch.setattr(tickets,"get_panels",AsyncMock(return_value=dict(open_tickets=0,panels=panels)))
    async def inspect(**args):
        return await dashboard.inspect_server(NS(get_guild=lambda i:guild),client.d,args)
    result=await inspect(action="compare",source="#counting",panel="B")
    assert result["differences"]["ticket_questions"]["source"]==[{"label":"Why?"}]
    result=await inspect(action="diagnose",panel="A")
    assert "Bot lacks embed_links" in result["panels"][0]["issues"]


@pytest.mark.asyncio
async def test_private_creation_uses_overwrites_at_creation():
    from unittest.mock import Mock
    role,default=Mock(),Mock()
    role.name="Staff"
    role.managed=False
    role.is_default.return_value=False
    role.__lt__=Mock(return_value=True)
    perms=NS(manage_guild=True,manage_channels=True,manage_roles=True,send_messages=True)
    member,me=Mock(id=1,guild_permissions=perms),Mock(id=2,guild_permissions=perms,top_role=10)
    guild=NS(owner_id=1,default_role=default,me=me,get_role=lambda i:role,
             fetch_member=AsyncMock(return_value=member),create_text_channel=AsyncMock(return_value=NS(id=9)))
    await bridge._discord_action(NS(get_guild=lambda i:guild),bridge.Device("",monotonic()+3600,("1",42)),
                                 dict(action="create_private",role="3",role_name="Staff",name="support"))
    grants=guild.create_text_channel.await_args.kwargs["overwrites"]
    assert grants[default].view_channel is False and grants[role].view_channel is True


@pytest.mark.asyncio
async def test_style_and_event(client,tmp_path,monkeypatch):
    monkeypatch.setenv("DATA_DIR",str(tmp_path))
    await client.call("save_style","assistant",language="de",color="#AABBCC")
    assert await client.call("preferences","assistant")=={}
    await client.approve()
    assert (await client.call("preferences","assistant"))["language"]=="de"
    assert dashboard.workspace((2,42),"style")["color"]=="#AABBCC"
    assert dashboard.workspace((1,43),"style")=={}
    await client.call("event","assistant",channel="Counting",name="Race",start="2099-12-01T10:00:00+01:00")
    await client.approve()
    assert "Race" in client.d.output["draft"] and not client.d.output["published"]
    client.channel.send.assert_not_awaited()


@pytest.mark.asyncio
async def test_clone_remaps_questions_and_roles(monkeypatch):
    from unittest.mock import Mock
    role=Mock(id=5,managed=False)
    role.name="Staff"
    role.is_default.return_value=False
    role.__lt__=Mock(return_value=True)
    perm=NS(manage_guild=True,manage_channels=True,manage_roles=True,view_channel=True,send_messages=True)
    member,me=Mock(id=1,guild_permissions=perm),Mock(id=2,guild_permissions=perm,top_role=10)
    channel=NS(name="support",id=4,permissions_for=lambda m:perm)
    guild=NS(id=42,owner_id=1,text_channels=[channel],get_channel=lambda i:channel,default_role=Mock(),
        roles=[role],get_role=lambda i:role,me=me,fetch_member=AsyncMock(return_value=member),
        create_category=AsyncMock(return_value=NS(id=444)))
    source=dict.fromkeys("embed_title embed_description embed_color embed_image_url embed_thumbnail_url select_placeholder ticket_welcome_title ticket_welcome_message ticket_created_message settings".split())
    source.update(name="Old",panel_id=1,channel_id="4",panel_type="button",categories=[dict(category_id=31,name="Help",staff_roles=["9"])],ticket_questions=[dict(label="Why",category_ids=[31])])
    monkeypatch.setattr(tickets,"get_panels",AsyncMock(return_value=dict(server=dict(staff_roles=[]),panels=[source],premium_configurable=True)))
    for k,v in dict(create_panel={"panel_id":5},upsert_category={"category_id":47},update_panel={},send_panel={}).items():
        monkeypatch.setattr(tickets,k,AsyncMock(return_value=v))
    monkeypatch.setattr(dashboard.guild_modules,"set_enabled",AsyncMock())
    await dashboard.workflow(NS(get_guild=lambda i:guild),bridge.Device("",monotonic()+3600,("1",42)),
        dict(action="clone_tickets",name="New",role="Staff",channel="support",source="Old"),True)
    assert tickets.upsert_category.await_args.args[2]["staff_roles"]==["5"]
    assert tickets.update_panel.await_args.args[2]["ticket_questions"][0]["category_ids"]==[47]


@pytest.mark.asyncio
@pytest.mark.parametrize("primary",[True,False])
async def test_verification_publish(client,monkeypatch,primary):
    from api.routes import verify
    channel=client.channel
    cfg=dict(verification_channel_id=channel.id if primary else 123, verified_role_id=77,enabled=True,
             panel_message_id=None if primary else 9,panel_channel_id=123)
    monkeypatch.setattr(verify.db_manager,"get_connection",AsyncMock(return_value=object()))
    monkeypatch.setattr(verify.store,"get_settings",AsyncMock(return_value=cfg))
    monkeypatch.setattr(verify.store,"count_verified",AsyncMock(return_value=1))
    save=AsyncMock()
    monkeypatch.setattr(verify.store,"save_settings",save)
    channel.send.return_value=NS(id=88,jump_url="https://discord.com/test")
    from unittest.mock import Mock
    view=object()
    build=Mock(return_value=view)
    member=NS(id=1,guild_permissions=client.perms)
    guild=NS(id=42,me=NS(),text_channels=[channel],get_role=lambda i:"verified",fetch_member=AsyncMock(return_value=member))
    bot=NS(get_guild=lambda i:guild,get_cog=lambda n:NS(build_panel=build))
    args=dict(action="send_panel",module="verification")
    if not primary:args["channel"]="#Counting"
    op=await dashboard.prepare(bot,client.d,args)
    channel.send.assert_not_awaited()
    client.perms.send_messages=False
    with pytest.raises(HTTPException):await dashboard.apply(bot,client.d,op)
    channel.send.assert_not_awaited()
    client.perms.send_messages=True
    result=await dashboard.apply(bot,client.d,op)
    assert result["primary"]==primary and result["url"]=="https://discord.com/test"
    assert channel.send.await_args.kwargs["view"] is view
    build.assert_called_once_with(guild,cfg,"verified")
    assert save.await_count==int(primary)


@pytest.mark.asyncio
async def test_manage_roles_lifecycle(monkeypatch):
    import discord
    from unittest.mock import Mock
    from api.routes import verify
    rights=discord.Permissions.all()
    actor=NS(id=1,guild_permissions=rights,top_role=7)
    me=NS(id=2,guild_permissions=rights,top_role=8)
    role=Mock(id=123456789012345678,position=2,managed=False,hoist=False,mentionable=False,
              colour=discord.Colour.default(),permissions=discord.Permissions.none(),delete=AsyncMock(),edit=AsyncMock())
    role.name="Unverified"
    role.is_default.return_value=False
    role.__lt__=lambda self,other:self.position<other
    target=NS(id=3,name="Test",top_role=1,add_roles=AsyncMock(),remove_roles=AsyncMock())
    guild=NS(id=42,owner_id=1,me=me,roles=[],members=[target],chunked=True,get_role=lambda i:role,
        create_role=AsyncMock(return_value=role),fetch_member=AsyncMock(side_effect=lambda i:actor if i==1 else target))
    bot=NS(get_guild=lambda i:guild if i==42 else None)
    d=bridge.Device("",monotonic()+3600,("1",42))
    monkeypatch.setattr(dashboard.feature_audit,"log_action",AsyncMock())
    async def perform(operation,**kw):
        args=dict(operation=operation,**kw)
        op=await dashboard.manage_role(bot,d,args)
        return await dashboard.manage_role(bot,d,args,op)
    await perform("create",name="Unverified",allow=["read_message_history"],color="#123456")
    assert guild.create_role.await_args.kwargs["permissions"].read_message_history
    assert guild.create_role.await_args.kwargs["colour"].value==0x123456
    guild.roles.append(role)
    await perform("assign",role=role.name,member="Test")
    await perform("remove",role=role.name,member="Test")
    target.add_roles.assert_awaited_once()
    target.remove_roles.assert_awaited_once()
    monkeypatch.setattr(verify.db_manager,"get_connection",AsyncMock())
    monkeypatch.setattr(verify.store,"get_settings",AsyncMock(return_value={}))
    monkeypatch.setattr(verify,"patch_verification",AsyncMock())
    from utils import autorole_service, autorole_store
    monkeypatch.setattr(autorole_store,"load",lambda gid:{"humans":[123]})
    monkeypatch.setattr(autorole_service,"save",AsyncMock())
    await perform("unverified",role=role.name)
    assert autorole_service.save.await_args.args[3]=={"humans":[123,role.id],"humans_enabled":True}
    assert verify.patch_verification.await_args.args[1]["remove_unverified_role"]
    from utils import ai_role_tools
    refs=AsyncMock(return_value=["autorole.humans"])
    monkeypatch.setattr(ai_role_tools,"references",refs)
    with pytest.raises(HTTPException):await perform("delete",role=role.name)
    refs.return_value=[]
    args=dict(operation="delete",role=role.name)
    pending=await dashboard.manage_role(bot,d,args)
    role.position=3
    with pytest.raises(HTTPException):await dashboard.manage_role(bot,d,args,pending)
    role.position=9
    with pytest.raises(HTTPException):await perform("delete",role=role.name)
    role.delete.assert_not_awaited()
    role.position=2
    await perform("delete",role=role.name)
    role.delete.assert_awaited_once()


@pytest.mark.asyncio
async def test_role_templates_and_private_access(client):
    from utils.ai_role_tools import report
    data=await client.call("manage_role","assistant",operation="templates")
    assert "ban_members" not in data["templates"]["moderator"]
    assert client.d.pending is None
    import discord
    actor, subject, me = object(), NS(id=5), object()
    def channel(i,hidden):
        return NS(name=str(i),id=i,type="text",permissions_for=lambda m:
                  discord.Permissions(view_channel=m is not hidden))
    guild=NS(me=me,channels=[channel(1,actor),channel(2,me),channel(3,subject),channel(4,None)])
    assert [c["id"] for c in report(guild,actor,subject)["channels"]]==["4"]


@pytest.mark.asyncio
async def test_role_bulk_undo_and_rule(monkeypatch,tmp_path):
    import discord
    from datetime import timedelta
    from utils import ai_role_tools
    from unittest.mock import Mock
    monkeypatch.setenv("DATA_DIR",str(tmp_path))
    monkeypatch.setattr(dashboard.feature_audit,"log_action",AsyncMock())
    async def direct(coro):
        return await coro
    monkeypatch.setattr(bridge,"run_on_bot_loop",direct)
    actor=NS(name="Owner",id=1,guild_permissions=discord.Permissions.all(),top_role=10,bot=False)
    me=NS(name="CloudTIX",id=2,guild_permissions=discord.Permissions.all(),top_role=8,bot=True)
    role=Mock(id=123456789012345678,position=2,managed=False,hoist=False,mentionable=False,
              colour=discord.Colour.default(),permissions=discord.Permissions.none())
    role.name="Community"
    role.is_default.return_value=False
    role.__lt__=lambda self,other:self.position<other
    target=NS(id=323456789012345678,name="Test",top_role=1,roles=[],bot=False,
              joined_at=discord.utils.utcnow()-timedelta(days=8))
    target.add_roles=AsyncMock(side_effect=lambda r,**kw: target.roles.append(r))
    target.remove_roles=AsyncMock(side_effect=lambda r,**kw: target.roles.remove(r))
    members={m.id:m for m in [actor,me,target]}
    guild=NS(id=42,owner_id=1,me=me,roles=[role],channels=[],members=list(members.values()),
             chunked=True,get_role=lambda i:role if i==role.id else None,
             fetch_member=AsyncMock(side_effect=members.get),get_member=members.get)
    role.guild=guild
    bot=NS(get_guild=lambda i:guild)
    d=bridge.Device("",monotonic()+3600,("1",42))
    async def run(operation,**kw):
        args=dict(operation=operation,role=role.name,**kw)
        return await dashboard.manage_role(bot,d,args)
    bulk=await run("bulk_assign",days=7)
    assert bulk["changes"]["targets"]==[str(target.id)]
    target.bot=True
    with pytest.raises(HTTPException):await dashboard.manage_role(bot,d,bulk["request"],bulk)
    target.bot=False
    step=await run("assign",member=str(target.id))
    await dashboard.manage_role(bot,d,step["request"],step)
    bridge._record(d,[step],"applied")
    assert d.history[0]["verified"] and target.roles==[role]
    undo=await bridge._restore(bot,d,"latest")
    await dashboard.manage_role(bot,d,undo["request"],undo)
    assert target.roles==[]
    with pytest.raises(HTTPException):await bridge._restore(bot,d,"latest")
    with pytest.raises(HTTPException):
        await run("birthday",member="Test",month_day="02-31")
    step=await run("birthday",member="Test",month_day=discord.utils.utcnow().strftime("%m-%d"))
    await dashboard.manage_role(bot,d,step["request"],step)
    await ai_role_tools.apply_rules(guild)
    assert target.roles==[role]
    schedules=dashboard.workspace(("0",42),"schedules")
    schedules[f"{role.id}-{target.id}"]["month_day"]=(discord.utils.utcnow()+timedelta(days=1)).strftime("%m-%d")
    dashboard.workspace(("0",42),"schedules",schedules)
    await ai_role_tools.apply_rules(guild)
    assert target.roles==[]
    step=await run("cancel_schedule",member="Test")
    await dashboard.manage_role(bot,d,step["request"],step)
    step=await run("temporary",member="Test",minutes=60)
    await dashboard.manage_role(bot,d,step["request"],step)
    assert target.roles==[role]
    schedules=dashboard.workspace(("0",42),"schedules")
    schedules[f"{role.id}-{target.id}"]["until"]=1
    dashboard.workspace(("0",42),"schedules",schedules)
    await ai_role_tools.apply_rules(guild)
    assert not target.roles and not dashboard.workspace(("0",42),"schedules")
    step=await run("rule",days=7)
    await dashboard.manage_role(bot,d,step["request"],step)
    role.permissions.administrator=True
    await ai_role_tools.apply_rules(guild)
    assert not target.roles
    role.permissions.administrator=False
    await ai_role_tools.apply_rules(guild)
    assert target.roles==[role]


def test_voice_rule_clips_sessions(tmp_path,monkeypatch):
    from utils import ai_role_tools,voice_stats_store as store
    monkeypatch.setattr(store,"DB_PATH",str(tmp_path/"voice.db"))
    store.initialize()
    now=35*store.DAY
    start=now-30*store.DAY
    store.checkpoint([(42,store.Session(3,1,start-900000,start+60000)),
                      (43,store.Session(3,1,now-900000,now))],None)
    assert ai_role_tools.voice_matches(42,1,now)=={"3"}
    assert ai_role_tools.voice_matches(42,2,now)==set()


@pytest.mark.asyncio
async def test_copy_access_rechecks_source_before_write(monkeypatch):
    import discord
    from unittest.mock import Mock
    from utils import ai_role_tools as tools
    monkeypatch.setattr(tools.feature_audit,"log_action",AsyncMock())
    src=Mock(id=9,managed=False)
    src.is_default.return_value=False
    src.__lt__=lambda self,other:True
    dst=Mock(id=8)
    dst.name="Support"
    overwrite=discord.PermissionOverwrite(send_messages=False)
    ch=NS(id=7,name="tickets",permissions_synced=False,overwrites={src:overwrite},
          permissions_for=lambda _:discord.Permissions.all(),overwrites_for=lambda _:overwrite,
          set_permissions=AsyncMock())
    guild=NS(id=42,owner_id=1,roles=[src,dst],get_role=lambda _:src,channels=[ch],
             me=NS(top_role=10),fetch_channel=AsyncMock(return_value=ch))
    async def call(step=None):
        return await tools.copy_access(guild,NS(id=1),dst,dict(source="9",channel="7"),step,
                                       lambda items,key:int(key),NS(expires=monotonic()+60))
    pending=await call()
    overwrite.send_messages=True
    with pytest.raises(HTTPException):await call(pending)
    ch.set_permissions.assert_not_awaited()
    result=await call(await call())
    assert result["verified"]
    ch.set_permissions.assert_awaited_once()


@pytest.mark.asyncio
async def test_server_plan_repair_and_no_republish(client,monkeypatch,tmp_path):
    monkeypatch.setenv("DATA_DIR",str(tmp_path))
    data={"42":{"current":76,"high_score":90}}
    monkeypatch.setattr(extras.store,"counting_load",lambda:data)
    monkeypatch.setattr(extras.store,"counting_save_all",lambda updated:None)
    steps=[dict(kind="settings",module="counting",changes=dict(channel="counting",enabled=True,require_alternate=True)),
           dict(kind="publish",module="counting")]
    assert (await client.call("preview_plan","assistant",steps=steps))["steps"]==steps
    assert not client.d.pending
    assert (await client.call("run_plan","assistant",steps=steps))["status"]=="pending"
    await client.approve()
    client.channel.send.assert_awaited_once()
    data["42"]["current"]=83
    assert (await client.call("repair_plan","assistant"))["status"]=="no_saved_drift"
    data["42"]["require_alternate"]=False
    assert (await client.call("repair_plan","assistant"))["status"]=="pending"
    await client.approve()
    assert data["42"]["require_alternate"] and data["42"]["current"]==83
    client.channel.send.assert_awaited_once()


@pytest.mark.asyncio
async def test_server_plan_invalid_and_stale(client):
    with pytest.raises(HTTPException):
        await client.call("run_plan","assistant",steps=[dict(kind="text",name="demo"),dict(kind="delete")])
    assert not client.d.pending
    await client.call("run_plan","assistant",steps=[dict(kind="text",name="demo")])
    client.channel.name="changed"
    with pytest.raises(HTTPException) as error:
        await client.approve()
    assert error.value.status_code==409


@pytest.fixture
def ticket_store(client,monkeypatch):
    rows=[dict(category_id=i,name=n,emoji="",staff_roles=["9"],button_style=2,discord_category_id="5",
               ticket_welcome_title="",ticket_welcome_message="",settings={"prefix":"old"},open_tickets=o)
          for i,n,o in ((1,"Frage",1),(2,"Tester",0))]
    panel=dict(name="Support",panel_id=3,channel_id=str(client.channel.id),categories=rows,settings={"ticket_limit":2},ticket_questions=[])
    async def upsert(gid,pid,data):
        row=next(r for r in rows if r["category_id"]==data["category_id"])
        row.update({k:v for k,v in data.items() if k!="actor"})
    async def delete(gid,cid):
        rows[:]=[r for r in rows if r["category_id"]!=cid]
    async def update(gid,pid,data):
        panel.update({k:v for k,v in data.items() if k!="actor"})
        return {}
    async def read(gid,actor=""):
        import copy
        return copy.deepcopy(dict(open_tickets=1,panels=[panel]))
    for name,value in dict(get_panels=read,upsert_category=upsert,delete_category=delete,update_panel=update).items():
        monkeypatch.setattr(tickets,name,value)
    client.d.mode="full"
    return panel


@pytest.mark.asyncio
async def test_ticket_categories_patch_keeps_unsent_values(client,ticket_store):
    form=[dict(label="Why?",type="paragraph",max_length=500)]
    result=await client.call("update","tickets",changes={"categories":[
        {"category":"Frage","name":"Question","ticket_welcome_message":"Hi {user}","settings":{"opening_questions":form}},
        {"category":"Tester","remove":True}]})
    assert result["status"]=="applied" and result["output"]["result"]["categories"]==["Question"]
    row=ticket_store["categories"][0]
    assert row["staff_roles"]==["9"] and row["settings"]["prefix"]=="old" and row["ticket_welcome_message"]=="Hi {user}"
    assert row["settings"]["opening_questions"][0]["label"]=="Why?"


@pytest.mark.asyncio
@pytest.mark.parametrize("patches",[
    [{"category":"Tester","name":"X"},{"category":"Frage","remove":True}],
    [{"category":"Tester","name":"X"},{"category":"Missing","name":"Y"}],
    [{"category":"Tester","name":"X"},{"category":"Frage","settings":{"unknown":1}}],
    [{"category":"Tester","name":"@everyone"}],[{"category":"Tester","panel_id":4}],[{"category":"Tester"}],
])
async def test_ticket_categories_reject_whole_batch(client,ticket_store,patches):
    with pytest.raises(HTTPException):
        await client.call("update","tickets",changes={"categories":patches})
    assert [r["name"] for r in ticket_store["categories"]]==["Frage","Tester"]


@pytest.mark.asyncio
async def test_ticket_category_save_without_premium_is_not_reported_as_saved(client,ticket_store,monkeypatch):
    monkeypatch.setattr(tickets,"upsert_category",AsyncMock())
    with pytest.raises(HTTPException,match="Check Premium"):
        await client.call("update","tickets",changes={"categories":[{"category":"Frage","ticket_welcome_title":"New"}]})
    assert client.d.result=="failed"


@pytest.mark.asyncio
async def test_ticket_panel_settings_merge_and_image(client,ticket_store):
    result=await client.call("update","tickets",changes={"embed_image_url":"https://example.org/a.gif",
        "settings":{"auto_team_alert":True,"auto_team_alert_seconds":300,"ticket_limit":None}})
    assert result["output"]["verified"]
    assert ticket_store["settings"]=={"auto_team_alert":True,"auto_team_alert_seconds":300}
    for bad in ({"embed_image_url":"http://example.org/a.gif"},{"settings":{"auto_alert_seconds":5}}):
        with pytest.raises(HTTPException):
            await client.call("update","tickets",changes=bad)


@pytest.mark.asyncio
async def test_connector_giveaway(client,monkeypatch):
    import aiosqlite
    from api.routes import giveaways as api
    mid = 1586921152117477436
    msg = NS(id=mid, jump_url="link", edit=AsyncMock(), delete=AsyncMock())
    client.channel.send.return_value = msg
    client.channel.fetch_message = AsyncMock(return_value=msg)
    client.guild.get_member = lambda _: None
    client.bot.add_view = lambda *a,**kw: None
    await dashboard.guild_modules.set_enabled(42,"giveaways",True)
    fields = dict(prize="Poster",channel="counting",winners=2,duration=15,
                  heading="Draw",description="{prize}",button_text="Join",button_emoji="🎉",
                  color=123,image_url="https://example.org/a.png")
    async with aiosqlite.connect(":memory:") as db:
        await api.store.ensure_schema(db)
        monkeypatch.setattr(api,"_db",AsyncMock(return_value=db))
        preview = await client.call("preview","giveaways",changes=fields)
        assert "giveaway_join_0" in str(preview["preview"])
        client.channel.send.assert_not_awaited()
        client.d.mode="auto"
        step=dict(module="giveaways",action="create",changes=fields,request_id="poster")
        assert (await client.call("steps","assistant",steps=[step]))["status"]=="pending"
        await client.approve()
        output=client.d.output
        assert output["id"]==str(mid) and output["url"].endswith(str(mid)) and output["ends_at"]
        assert "giveaway_join_"+str(mid) in str(msg.edit.await_args.kwargs["view"].to_components())
        client.d.mode="full"
        retry=await client.call("create","giveaways",changes=fields,request_id="poster")
        assert retry["output"]==output
        client.d.mode="ask"
        plan=[dict(kind="publish",module="giveaways",changes=fields,request_id="poster")]
        assert (await client.call("run_plan","assistant",steps=plan))["status"]=="pending"
        await client.approve()
        report=client.d.output["steps"][0]
        assert report["id"]==output["id"] and report["ends_at"]==output["ends_at"]
        edits=[dict(kind="settings",module="giveaways",id=str(mid),changes={"button_text":"Enter"})]
        await client.call("run_plan","assistant",steps=edits)
        await client.approve()
        assert (await client.call("read","giveaways",id=str(mid)))["button_label"]=="Enter"
        assert not dashboard.workspace(client.d.owner,"blueprint")
        client.channel.send.assert_awaited_once()
        assert (await client.call("list","giveaways"))["running"]==1
        assert not (await client.call("diagnose","giveaways"))["issues"]
        client.d.mode="ask"
        await client.call("update","giveaways",id=str(mid),changes={"heading":"New"})
        await client.approve()
        assert (await client.call("read","giveaways",id=str(mid)))["title"]=="New"
        for entrant in (101,102,103):
            await api.store.add_entry(db,mid,entrant)
        assert (await client.call("read","giveaways",id=str(mid)))["entry_count"]==3
        monkeypatch.setattr(api,"_announce",AsyncMock())
        for action in ("end","reroll","cancel"):
            await client.call(action,"giveaways",id=str(mid))
            await client.approve()
            assert client.d.output["id"]==str(mid)


@pytest.mark.asyncio
async def test_missing_music_and_plan_resources(client,monkeypatch):
    from api.routes import music
    client.guild.voice_channels=[]
    monkeypatch.setattr(music,"_db",AsyncMock())
    monkeypatch.setattr(music.store,"get_settings",AsyncMock(return_value=dict(channel_id=88,volume=42)))
    saved=await client.call("read","music")
    assert saved["channel"] is None and saved["warnings"] and saved["volume"]==42
    assert (await client.call("diagnose","music"))["issues"]
    for module,changes in [("welcome",dict(channel="kanal-gibt-es-nicht")),
                           ("autorole",dict(humans=["1586921152117477436"]))]:
        with pytest.raises(HTTPException):
            await client.call("preview_plan","assistant",steps=[dict(kind="settings",module=module,changes=changes)])
    steps=[dict(kind="text",name="prizes"),dict(kind="publish",module="giveaways",
           channel="prizes",changes={"prize":"Poster"})]
    assert (await client.call("preview_plan","assistant",steps=steps))["steps"]==steps
    client.channel.send.assert_not_awaited()


def test_nested_component_ids():
    component={"options":[{"emoji":{"id":1586921152117477436}}]}
    assert bridge._wire_ids(component)["options"][0]["emoji"]["id"]=="1586921152117477436"


@pytest.mark.asyncio
async def test_history_repairing(client,monkeypatch):
    data={"42":{"allow_chat":True}}
    monkeypatch.setattr(extras.store,"counting_load",lambda:data)
    monkeypatch.setattr(extras.store,"counting_save_all",lambda updated:None)
    await client.call("update","counting",changes={"allow_chat":False})
    await client.approve()
    key=client.d.history[0]["undo"]
    assert key and not dashboard.workspace(("2",42),"history")
    await bridge.connection(client.request,42,dict(action="disconnect"),client.bot)
    fresh=bridge.Device("ABC",monotonic()+300)
    bridge._devices["a"*64]=fresh
    await bridge.connection(client.request,42,dict(action="pair",code="ABC"),client.bot)
    assert (await client.call("history","assistant"))["history"][0]["undo"]==key
    await client.call("undo","assistant",id=key)
    await bridge.connection(client.request,42,dict(action="approve",revision=fresh.revision),client.bot)
    assert data["42"]["allow_chat"]

@pytest.mark.asyncio
async def test_pairing_clock(client,monkeypatch):
    clock=1000
    monkeypatch.setattr(bridge,"time",NS(monotonic=lambda:clock))
    device=bridge.Device("ABC",clock+300)
    bridge._devices["a"*64]=device
    await bridge.connection(client.request,42,dict(action="pair",code="ABC"),client.bot)
    clock+=1200
    status=bridge.DeviceCall(action="status",digest="a"*64)
    assert (await bridge.device_call(client.request,status,client.bot))["status"]=="connected"
    assert device.expires-clock==2400
    other=bridge.DeviceCall(action="initialize",digest="b"*64)
    await bridge.device_call(client.request,other,client.bot)
    other.action="status"
    assert "code" in await bridge.device_call(client.request,other,client.bot)
    clock+=2400
    with pytest.raises(HTTPException) as expired:
        await bridge.device_call(client.request,status,client.bot)
    assert expired.value.status_code==404


@pytest.mark.asyncio
async def test_server_language_and_prefix(client,monkeypatch,tmp_path):
    from utils import guild_locale, guild_delivery, Tools
    monkeypatch.setattr(guild_locale,"DB_PATH",str(tmp_path/"prefix.db"))
    monkeypatch.setattr(guild_locale,"_languages",{})
    monkeypatch.setattr(Tools,"invalidate_prefix_cache",lambda gid:None)
    refreshed=[]
    monkeypatch.setattr(guild_delivery,"refresh_existing",lambda bot,gid:refreshed.append(gid))
    assert (await client.call("read","setup"))["language_set"] is False
    await client.call("update","setup",changes={"language":"de"})
    assert guild_locale.language(42)=="en"
    await client.approve()
    saved=await client.call("read","setup")
    assert saved["language"]=="de" and saved["prefix"]==">" and refreshed==[42]
    await client.call("update","setup",changes={"prefix":"!"})
    await client.approve()
    assert (await client.call("read","setup"))["prefix"]=="!" and guild_locale.language(42)=="de"
    for wrong in ({"language":"fr"},{"prefix":""},{"prefix":"x"*11},{"progress":{}}):
        with pytest.raises(HTTPException):
            await client.call("update","setup",changes=wrong)


@pytest.mark.asyncio
async def test_log_channels(client):
    from api.routes import logging_cfg
    assert set(dashboard.LOG_TYPES)==set(logging_cfg.CATEGORIES)
    cache={42:{"log_channels":{"voice_events":123}}}
    async def save(gid,channels,enabled,*rest):
        cache[gid]=dict(log_channels=channels,log_enabled=enabled)
    client.bot.get_cog=lambda name:NS(config_cache=cache,_save_log_config=save)
    await client.call("update","logging",changes={"message_events":"counting"})
    assert "message_events" not in cache[42]["log_channels"]
    await client.approve()
    state=await client.call("read","logging")
    assert state["message_events"]==str(client.channel.id) and state["message_events_enabled"]
    assert state["voice_events"]=="123"
    await client.call("update","logging",changes={"message_events":None})
    await client.approve()
    assert not cache[42]["log_enabled"]["message_events"]
    client.perms.view_channel=False
    with pytest.raises(HTTPException):
        await client.call("update","logging",changes={"message_events":str(client.channel.id)})


@pytest.mark.asyncio
async def test_queue_settings(client,monkeypatch):
    from api.routes import supportqueue as queue
    client.perms.connect=client.perms.speak=True
    client.guild.voice_channels=[NS(name="Lobby",id=456,permissions_for=lambda m:client.perms)]
    client.guild.roles=[NS(name="Help",id=789,managed=False)]
    state=dict(enabled=False,volume=80,channel_id=None,notify_channel_id=None,ping_role_id=None,
               audio={"open":{"custom":False}},premium=True)
    async def save(gid,data,actor,bot):
        state.update(data)
    monkeypatch.setattr(queue,"get_settings",AsyncMock(return_value=state))
    monkeypatch.setattr(queue,"save_settings",save)
    await client.call("update","supportqueue",changes=dict(channel_id="Lobby",notify_channel_id="Counting",ping_role_id="Help"))
    await client.approve()
    assert (state["channel_id"],state["notify_channel_id"],state["ping_role_id"])==("456",str(client.channel.id),"789")
    monkeypatch.setattr(queue.audio,"premium",lambda *a,**kw:False)
    with pytest.raises(HTTPException):
        await client.call("update","supportqueue",changes={"audio_open":"https://example.org/a.ogg"})
    monkeypatch.setattr(queue,"reset_audio",AsyncMock())
    await client.call("update","supportqueue",changes={"audio_open":None})
    await client.approve()
    queue.reset_audio.assert_awaited_once_with(42,"open","1",client.bot)
    monkeypatch.setattr(queue.audio,"premium",lambda *a,**kw:True)
    monkeypatch.setattr(queue,"_guild_or_404",AsyncMock(return_value=client.guild))
    jobs={}
    monkeypatch.setattr(queue.audio,"JOBS",jobs)
    def start(gid,kind,data,actor):
        assert data=={"url":"https://example.org/a.ogg"}
        jobs["job"]=dict(id="job",guild_id=gid,kind=kind,status="queued",expires=9999999999)
        return {"id":"job","status":"queued"}
    monkeypatch.setattr(queue.audio,"start_import",start)
    await client.call("update","supportqueue",changes={"audio_closed":"https://example.org/a.ogg"})
    assert not jobs
    await client.approve()
    assert (await client.call("read","supportqueue"))["import_closed"]["status"]=="queued"
