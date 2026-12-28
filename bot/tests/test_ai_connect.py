from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import pytest
from fastapi import HTTPException
from api.routes import dashboard_ai as ai


@pytest.mark.asyncio
async def test_pairing(monkeypatch):
    monkeypatch.setattr(ai, "_devices", {})
    execute = AsyncMock()
    monkeypatch.setattr(ai, "_execute", execute)
    async def client(action, **args):
        return await ai.device_call(NS(state=NS(trusted_actor={"service": "public"})),
                                    ai.DeviceCall(action=action, digest="a"*64, args=args))
    async def account(action, actor="1", guild=42, **data):
        request = NS(headers={"x-firewall-actor":actor, "x-dashboard-guild-access":str(guild)})
        return await ai.connection(request, guild, dict(action=action, **data), NS(get_guild=lambda i: NS()))
    await client("initialize")
    code = (await client("status"))["code"]
    assert not (await account("pair", code=code))["tested"]
    with pytest.raises(HTTPException):
        await account("pair", actor="2", code=code)
    assert (await client("status"))["status"] == "connected"
    assert (await account("status"))["tested"]
    await client("propose", modules={"tickets":True})
    state = await account("status")
    for args in [dict(actor="2"),dict(guild=43)]:
        with pytest.raises(HTTPException):
            await account("approve", revision=state["revision"], **args)
    with pytest.raises(HTTPException):
        await account("approve", revision="old")
    execute.assert_not_called()
    await account("approve", revision=state["revision"])
    with pytest.raises(HTTPException):
        await account("approve", revision=state["revision"])
    execute.assert_awaited_once()
    assert (await client("status"))["status"] == "applied"
    await account("disconnect")
    with pytest.raises(HTTPException):
        await client("status")
    await client("initialize")
    ai._devices["a"*64].expires = 0
    with pytest.raises(HTTPException):
        await client("status")


@pytest.mark.parametrize("args", [{}, {"modules":{"tickets":"false"}}, {"modules":{"rp-assistant":True}},
                                   {"path":"admin"}, {"welcome":{"message":"@everyone","channel_id":"1"*18}}])
def test_bad_proposal(args):
    with pytest.raises(HTTPException):
        ai._draft(args)


@pytest.mark.asyncio
async def test_auto_permissions_and_mixed_review(monkeypatch):
    from time import monotonic
    d = ai.Device("", monotonic()+60, ("1",42), mode="auto")
    monkeypatch.setattr(ai, "_devices", {"a"*64:d})
    execute = AsyncMock()
    monkeypatch.setattr(ai, "_execute", execute)
    async def direct(coro):
        return await coro
    monkeypatch.setattr(ai, "run_on_bot_loop", direct)
    perms = NS(manage_guild=False)
    bot = NS(get_guild=lambda i:NS(fetch_member=AsyncMock(return_value=NS(guild_permissions=perms))))
    async def propose(**modules):
        req = NS(state=NS(trusted_actor={"service":"public"}))
        call = ai.DeviceCall(action="propose", digest="a"*64, args={"modules":modules})
        return await ai.device_call(req, call, bot)
    with pytest.raises(HTTPException) as exc:
        await propose(counting=True)
    assert exc.value.status_code == 403
    execute.assert_not_called()
    d.last_write = 0
    perms.manage_guild = True
    assert (await propose(counting=True))["status"] == "applied"
    assert (await propose(counting=False,automod=False))["status"] == "pending"
    execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_modes_and_discord(monkeypatch):
    from time import monotonic
    d = ai.Device("", monotonic()+60, ("1",42), binding="current")
    monkeypatch.setattr(ai, "_devices", {"a"*64:d})
    async def direct(coro):
        return await coro
    monkeypatch.setattr(ai, "run_on_bot_loop", direct)
    member = NS(id=1, top_role=6, guild_permissions=NS(manage_guild=True,ban_members=True))
    target = NS(id=123456789012345678, top_role=3, name="Wexo")
    guild = NS(me=NS(id=2, top_role=5, guild_permissions=NS(ban_members=True)),owner_id=99,
               fetch_member=AsyncMock(side_effect=lambda i:member if i==1 else target),ban=AsyncMock())
    bot = NS(get_guild=lambda i:guild)
    monkeypatch.setattr(ai.feature_audit,"log_action",AsyncMock())
    req = NS(state=NS(trusted_actor={"service":"public"}),headers={"x-firewall-actor":"1","x-dashboard-guild-access":"42"})
    async def change(mode,binding="current"):
        return await ai.connection(req,42,dict(action="mode",mode=mode,binding=binding),bot)
    with pytest.raises(HTTPException):
        await change("full","stale")
    with pytest.raises(HTTPException):
        await change("invalid")
    for mode in ("ask","auto","full"):
        await change(mode)
        call = ai.DeviceCall(action="discord",digest="a"*64,args=dict(action="ban",member_id=str(target.id)))
        result = await ai.device_call(req,call,bot)
        if mode != "full":
            assert result["status"]=="pending" and d.pending[0]["username"]=="Wexo"
            guild.ban.assert_not_called()
            await ai.connection(req,42,dict(action="reject",revision=d.revision),bot)
    guild.ban.assert_awaited_once()
    assert guild.ban.await_args.kwargs["delete_message_seconds"]==0
    target.top_role=8
    d.last_write=0
    with pytest.raises(HTTPException):
        await ai.device_call(req,call,bot)
    guild.ban.assert_awaited_once()


@pytest.mark.parametrize("args", [dict(action="ban",member_id="Wexo"),dict(action="create_channel",name="a/b"),
                                  dict(action="post",banner="../token",channel_id="1"*18,message="hi"),
                                  dict(action="pause",guild_id=1),dict(action="volume",value=101)])
def test_bad_action(args):
    with pytest.raises(HTTPException):
        ai._discord_op(args)


def test_styled_names_and_collisions():
    assert ai._normal("👑・𝗢𝘄𝗻𝗲𝗿") == ai._normal("ᴏᴡɴᴇʀ") == "owner"
    members = [NS(id=1,name="fu.dev",display_name="Wexo")]
    assert ai._unique(members,"𝒲𝑒𝓍𝑜")=="1"
    members.append(NS(id=2,name="Wexo"))
    with pytest.raises(HTTPException):
        ai._unique(members,"wexo")
    with pytest.raises(HTTPException):
        ai._unique(members,"wex")


@pytest.mark.asyncio
async def test_member_pages_owner_and_visibility():
    people = [NS(id=i,name=str(i),display_name=str(i),bot=False,status="online" if i else "offline") for i in range(52)]
    role = NS(id=64,name="👑・𝗢𝘄𝗻𝗲𝗿",members=people[1:3],permissions=NS(administrator=True))
    guild = NS(name="test",owner=people[0],owner_id=0,member_count=52,members=people,roles=[role],
               me=people[1],chunked=True,text_channels=[])
    bot = NS(intents=NS(presences=True))
    async def read(action,**args):
        return await ai._directory(bot,guild,people[0],dict(action=action,**args))
    stats = await read("server")
    assert stats["online"]==51 and stats["offline_or_invisible"]==1
    assert (await read("roles",query="Owner"))["items"][0]["count"]==2
    assert (await read("members",role="owner"))["items"][0]["id"]!="0"
    assert (await read("members"))["next_offset"]==50
    assert len((await read("members",offset=50))["items"])==2
    bot.intents.presences=False
    assert (await read("server"))["online"] is None
    guild.text_channels=[NS(name="secret",id=4,permissions_for=lambda m:NS(view_channel=m.id==1))]
    assert (await read("channels"))["total"]==0
    with pytest.raises(HTTPException):
        await read("latest",channel_id="4")


@pytest.mark.asyncio
async def test_timeout_and_voice():
    from time import monotonic
    d=ai.Device("",monotonic()+60,("1",42))
    perms=NS(manage_guild=True,moderate_members=True,mute_members=True,view_channel=True)
    actor=NS(id=1,top_role=6,guild_permissions=perms)
    target=NS(id=4,top_role=1,guild_permissions=NS(administrator=False),bot=False,timeout=AsyncMock(),
              edit=AsyncMock(),voice=NS(channel=NS(permissions_for=lambda member:perms)))
    guild=NS(me=NS(id=2,top_role=5,guild_permissions=perms),owner_id=3,
             fetch_member=AsyncMock(side_effect=lambda i:actor if i==1 else target))
    bot=NS(get_guild=lambda i:guild)
    await ai._discord_action(bot,d,dict(action="timeout",member_id="4",minutes=10))
    assert target.timeout.await_args.args[0].total_seconds()==600
    await ai._discord_action(bot,d,dict(action="voice_mute",member_id="4"))
    assert target.edit.await_args.kwargs["mute"] is True
    perms.mute_members=False
    with pytest.raises(HTTPException):
        await ai._discord_action(bot,d,dict(action="voice_unmute",member_id="4"))


def test_dashboard_and_timeout_validation():
    assert ai._discord_op(dict(action="automod_rule",rule=next(iter(ai.automod.store.RULES)),enabled=True))
    for op in (dict(action="timeout",member_id="1"*18,minutes=40321),
               dict(action="leveling",min_xp=25,max_xp=12,cooldown_seconds=60),
               dict(action="automod_rule",rule="invalid",enabled=True)):
        with pytest.raises(HTTPException):
            ai._discord_op(op)


@pytest.mark.asyncio
async def test_last_author_and_ticket():
    from time import monotonic
    import datetime
    async def history(limit):
        assert limit == 1
        yield NS(id=5, author=NS(display_name="Z",name="z"), channel=channel,
                 created_at=datetime.datetime.now(datetime.timezone.utc), jump_url="link",content="private")
    channel=NS(name="💬・𝗖𝗵𝗮𝘁",id=4,permissions_for=lambda m:NS(view_channel=True,read_message_history=True),
               history=history,last_message_id=5)
    guild=NS(text_channels=[channel],me=NS(),id=42)
    member=NS(id=1)
    result=await ai._directory(NS(),guild,member,dict(action="latest",channel="chat"))
    assert result["latest"]["author"]=="Z" and "private" not in str(result)
    assert ai._discord_op(dict(action="ping",member_id="1"*18,channel_id="2"*18))["message"]==""
    cog=NS(db=NS(fetchall=lambda *args:[dict(name="𝗦𝘂𝗽𝗽𝗼𝗿𝘁",category_id=13)]),
           create_ticket_flow=AsyncMock(return_value=channel))
    from unittest.mock import patch
    with patch.object(ai.guild_modules,"is_enabled",return_value=True):
        result=await ai._ticket(NS(get_cog=lambda name:cog),NS(expires=monotonic()+60),guild,member,
                                dict(action="open_ticket",category="support"))
    assert result["channel_id"]=="4" and cog.create_ticket_flow.await_args.args[1]==13


@pytest.mark.asyncio
async def test_resume_default_and_expiry(monkeypatch):
    monkeypatch.setattr(ai, "_devices", {})
    monkeypatch.setattr(ai, "_ended", {})
    req=NS(state=NS(trusted_actor={"service":"public"}),headers={"x-firewall-actor":"1","x-dashboard-guild-access":"42"})
    async def ask(action,**args):
        return await ai.device_call(req,ai.DeviceCall(digest="b"*64,action=action,args=args))
    async def account(action,**args):
        return await ai.connection(req,42,dict(action=action,**args),NS(get_guild=lambda i:True))
    with pytest.raises(HTTPException):
        await ask("initialize",resume_only=True)
    await ask("initialize")
    code=(await ask("status"))["code"]
    await ask("initialize")
    assert (await ask("status"))["code"]==code
    state=await account("pair",code=code,automatic=True)
    assert state["mode"]=="ask"
    assert (await ask("initialize"))["paired"]
    assert "code" not in await ask("status")
    assert (await ask("propose",modules={"music":True}))["status"]=="pending"
    state=await account("status")
    record=await account("reject",revision=state["revision"])
    assert record["history"][0]["result"]=="rejected"
    ai._devices["b"*64].expires=0
    assert (await account("status"))["ended"]=="timeout"


@pytest.mark.asyncio
async def test_public_feed_skips_private_and_no_history():
    from datetime import datetime
    def channel(view,read):
        async def history(limit):
            assert view and read
            yield NS(created_at=datetime.now(),author=NS(id=55),content="Prize",embeds=[],components=[],jump_url="url")
        return NS(name="🎁・Giveaways",is_nsfw=lambda:False,history=history,
                  permissions_for=lambda p:NS(view_channel=view or p.id==55,read_message_history=read or p.id==55))
    guild=NS(me=NS(id=55),default_role=NS(id=1),text_channels=[channel(False,True),channel(True,False),channel(True,True)],
             get_member=lambda i:NS(id=55))
    bot=NS(get_guild=lambda i:guild if i==ai.SUPPORT_GUILD else None,is_ready=lambda:True,is_closed=lambda:False)
    result=await ai._public_feed(bot,"giveaway")
    assert result["online"] and [p["text"] for p in result["posts"]]==["Prize"]
    assert not (await ai._public_feed(bot,"private"))["posts"]
    with pytest.raises(HTTPException):
        await ai.connection(NS(headers={"x-firewall-actor":"1","x-dashboard-guild-access":str(ai.SUPPORT_GUILD)}),
                            ai.SUPPORT_GUILD,dict(action="pair",code=""),bot)


@pytest.mark.asyncio
async def test_voice_directory_roles_and_denied_ban():
    from time import monotonic
    from datetime import datetime
    member=NS(id=1,display_name="Example",name="example",bot=False,joined_at=datetime(2026,1,1),
              roles=[NS(name="Team",is_default=lambda:False)],guild_permissions=NS(manage_guild=True,ban_members=True))
    voice=NS(id=20,name="Music",members=[member],category=None,permissions_for=lambda m:NS(view_channel=True))
    guild=NS(me=NS(id=3,guild_permissions=NS(ban_members=False)),voice_channels=[voice],text_channels=[],
             fetch_member=AsyncMock(side_effect=lambda i:member if i==1 else NS(id=5)))
    result=await ai._directory(NS(),guild,member,{"action":"channels"})
    assert result["items"][0]["occupants"][0]["name"]=="Example"
    profile=ai._profile(member,False)
    assert profile["joined_at"].startswith("2026") and profile["roles"]==["Team"]
    with pytest.raises(HTTPException) as e:
        await ai._discord_action(NS(get_guild=lambda i:guild),ai.Device("",monotonic()+60,("1",42)),
                                 dict(action="ban",member_id="5"))
    assert e.value.detail=="Bot lacks ban_members"


@pytest.mark.parametrize("url", ["http://example.org/a", "file:///etc/passwd", "https://u:p@example.org/a", None])
def test_bad_post_image(url):
    with pytest.raises(HTTPException):
        ai._discord_op(dict(action="post",channel_id="1"*18,message="hi",image_url=url))


@pytest.mark.asyncio
async def test_post_image_and_text():
    import discord, time
    from unittest.mock import Mock
    channel = Mock(spec=discord.TextChannel)
    channel.send = AsyncMock(return_value=NS(id=42))
    perms = NS(view_channel=True,send_messages=True,embed_links=True)
    channel.permissions_for.return_value = perms
    member = NS(guild_permissions=NS(manage_guild=True))
    guild = NS(me=object(),get_channel=lambda _:channel,fetch_member=AsyncMock(return_value=member))
    bot = NS(get_guild=lambda _:guild)
    device = NS(owner=(1,2),expires=time.monotonic()+60)
    args = dict(action="post",channel_id="1"*18,message="Hello\n@everyone")
    await ai._discord_action(bot,device,ai._discord_op(args))
    assert "embed" not in channel.send.call_args.kwargs
    args["image_url"]="https://example.org/test.png"
    await ai._discord_action(bot,device,ai._discord_op(args))
    assert channel.send.call_args.kwargs["embed"].image.url==args["image_url"]
    assert not channel.send.call_args.kwargs["allowed_mentions"].everyone
    perms.embed_links=False
    with pytest.raises(HTTPException):
        await ai._discord_action(bot,device,ai._discord_op(args))
    assert channel.send.await_count==2


@pytest.mark.asyncio
async def test_post_components_v2():
    import discord, time
    from unittest.mock import Mock
    channel = Mock(spec=discord.TextChannel)
    channel.send = AsyncMock(return_value=NS(id=42))
    channel.permissions_for.return_value = NS(view_channel=True, send_messages=True, embed_links=True)
    member = NS(guild_permissions=NS(manage_guild=True))
    guild = NS(me=object(), get_channel=lambda _:channel, fetch_member=AsyncMock(return_value=member))
    device = NS(owner=(1,2), expires=time.monotonic()+60)
    layout = {"kind":"v2", "color":"#12AB34", "blocks":[{"type":"text", "text":"# <:ct_check:123456789012345678> Hello"}, {"type":"buttons", "buttons":[{"label":"Website", "url":"https://example.org"}]}]}
    op = ai._discord_op(dict(action="post", channel_id="1"*18, layout=layout))
    await ai._discord_action(NS(get_guild=lambda _:guild), device, op)
    assert isinstance(channel.send.call_args.kwargs["view"], discord.ui.LayoutView)
    card = channel.send.call_args.kwargs["view"].to_components()[0]
    assert card["accent_color"] == 0x12AB34
    assert card["components"][0]["content"] == "# <:ct_check:123456789012345678> Hello"
    assert channel.send.call_args.args == ()
    assert not channel.send.call_args.kwargs["allowed_mentions"].everyone
    with pytest.raises(HTTPException):
        ai._discord_op(dict(action="post", channel_id="1"*18, layout=layout, message="extra"))
    with pytest.raises(HTTPException):
        ai._discord_op(dict(action="post", channel_id="1"*18, layout={"kind":"v2", "blocks":[{"type":"buttons", "buttons":[{"label":"bad", "url":"javascript:bad"}]}]}))


@pytest.mark.asyncio
async def test_support_owner_pairing_and_revocation(monkeypatch):
    from utils import dashboard_roles

    owners = {"10"}
    monkeypatch.setattr(dashboard_roles, "is_owner", owners.__contains__)
    monkeypatch.setattr(ai, "_devices", {})
    monkeypatch.setattr(ai, "_ended", {})
    bot = NS(get_guild=lambda gid: NS() if gid == ai.SUPPORT_GUILD else None)

    async def client(action):
        request = NS(state=NS(trusted_actor={"service": "public"}))
        return await ai.device_call(request, ai.DeviceCall(action=action, digest="c"*64), bot)

    async def account(actor, action, **kwargs):
        request = NS(headers={"x-firewall-actor": actor,
                              "x-dashboard-guild-access": str(ai.SUPPORT_GUILD)})
        return await ai.connection(request, ai.SUPPORT_GUILD, dict(action=action, **kwargs), bot)

    await client("initialize")
    code = (await client("status"))["code"]
    with pytest.raises(HTTPException) as denied:
        await account("11", "pair", code=code)
    assert denied.value.status_code == 403
    await account("10", "pair", code=code)
    assert (await client("status"))["status"] == "connected"
    owners.clear()
    with pytest.raises(HTTPException) as revoked:
        await client("status")
    assert revoked.value.status_code == 403
    assert not (await account("10", "disconnect"))["connected"]


@pytest.mark.asyncio
async def test_bot_emojis_offer_the_mono_pack_but_no_other_manual_extras(monkeypatch):
    from time import monotonic
    from utils import application_emojis
    entries = application_emojis.MANIFEST["emojis"]
    pending = "mono_party"
    monkeypatch.setattr(application_emojis, "_cache", lambda _: {
        e["key"]: {"name": e["name"], "sha256": e["sha256"], "id": "123456789012345678", "animated": e["animated"]}
        for e in entries if e["key"] != pending})
    monkeypatch.setattr(ai, "_devices", {"a"*64: ai.Device("", monotonic()+60, None)})
    codes = await ai.device_call(NS(state=NS(trusted_actor={"service": "public"})),
                                 ai.DeviceCall(action="bot_emojis", digest="a"*64), NS(application_id=123))
    mono = {e["key"] for e in entries if e["file"].startswith("mono/")}
    extras = {e["key"] for e in entries if e.get("manual_only")} - mono
    assert mono - {pending} <= codes.keys() and "neutral_ticket" in codes
    assert pending not in codes
    assert extras and not extras & codes.keys()
