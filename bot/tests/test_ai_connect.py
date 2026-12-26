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
    d = ai.Device("", monotonic()+60, ("1",42), automatic=True)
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
