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
