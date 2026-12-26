from time import monotonic
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from api.routes import dashboard_ai as bridge, extras, guilds, tickets
from utils import ai_dashboard as dashboard


@pytest.fixture
def client(monkeypatch):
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
    guild=NS(id=42,me=NS(),fetch_member=AsyncMock(return_value=NS(id=1,guild_permissions=perms)),
             text_channels=[channel],get_channel=lambda i:channel if i==channel.id else None)
    bot=NS(get_guild=lambda i:guild if i==42 else None,get_cog=lambda name:NS(rules_view=lambda data: "card"))
    d=bridge.Device("",monotonic()+3600,("1",42))
    monkeypatch.setattr(bridge,"_devices",{"a"*64:d})
    request=NS(state=NS(trusted_actor={"service":"public"}),headers={"x-firewall-actor":"1","x-dashboard-guild-access":"42"})
    async def call(action,module,**kwargs):
        return await bridge.device_call(request,bridge.DeviceCall(action="dashboard",digest="a"*64,
            args=dict(action=action,module=module,**kwargs)),bot)
    async def approve():
        return await bridge.connection(request,42,dict(action="approve",revision=d.revision),bot)
    return NS(call=call,approve=approve,d=d,channel=channel,perms=perms)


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
    patch=AsyncMock()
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
