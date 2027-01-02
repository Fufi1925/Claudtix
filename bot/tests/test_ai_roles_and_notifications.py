"""Connected AI: vanity roles and social notifications through the existing dashboard tool."""
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from test_ai_dashboard import client  # noqa: F401  (shared fixture)
from test_ai_events import CHANNEL, Role, change
from utils import ai_dashboard as dashboard, social_platforms as platforms, social_service as social, social_store, vanity_store as vanity

UC = "UC" + "a" * 22


@pytest.fixture
def server(client, monkeypatch, tmp_path):
    monkeypatch.setattr(vanity, "DB_PATH", str(tmp_path / "vanity.db"))
    monkeypatch.setattr(social_store, "DB_PATH", str(tmp_path / "notify.db"))
    guild, perms = client.guild, client.perms
    perms.manage_roles = perms.mention_everyone = perms.attach_files = True
    perms.administrator, perms.value = False, 0
    guild.name, guild.owner_id, guild.member_count, guild.icon = "Test", 9, 10, None
    guild.members, guild.get_member, guild.vanity_url_code = [NS(id=77, name="Mika", display_name="Mika")], lambda _: None, None
    guild.roles = [Role(500000000000000001, "VIP", 1), Role(500000000000000002, "Admin", 2, 8)]
    guild.get_role = lambda rid: next((r for r in guild.roles if r.id == rid), None)
    guild.me.top_role = Role(3, "Bot", 50)
    guild.fetch_member.return_value.top_role = Role(4, "Mod", 20)
    engine = NS(platforms={cls.key: cls(None) for cls in platforms.PLATFORMS}, soon=lambda ids: None, wake=None, pushed_at={}, push_round=0)
    engine.platforms["youtube"].resolve = AsyncMock(return_value=platforms.profile("youtube", UC, "@kanal", "Kanal", "https://www.youtube.com/channel/" + UC))
    cogs = {"NotifCommands": NS(engine=engine)}
    client.bot.get_cog, client.bot.intents = cogs.get, NS(presences=True)
    return client


@pytest.mark.asyncio
async def test_vanity_roundtrip_needs_approval(server):
    await server.call("update", "vanityroles", changes={"rules": [{"text": ".gg/Test", "role": "VIP", "log_channel": "counting"}]})
    assert vanity.list_rules(42) == [], "nothing is saved before approval"
    await server.approve()
    await change(server, "vanityroles", enabled=True, remove_after=10, exempt_roles=["Admin"], exempt_members=["Mika"], granted_message={"message": "Hi {user.name}"})
    saved = await server.call("read", "vanityroles")
    assert saved["rules"][0]["text"] == ".gg/test" and saved["rules"][0]["role"] == "VIP" and saved["rules"][0]["log_channel_id"] == CHANNEL
    assert (saved["enabled"], saved["remove_after"], saved["exempt_roles"], saved["exempt_members"]) == (True, 10, ["500000000000000002"], ["77"])
    assert saved["granted_message"]["message"] == "Hi {user.name}"
    await change(server, "vanityroles", rules=[{"text": "test", "new_text": "neu", "enabled": False}], granted_message=None)
    assert [(rule["vanity"], rule["enabled"]) for rule in vanity.list_rules(42)] == [("neu", False)]
    assert vanity.load_settings(42)["granted"]["message"] is None
    await change(server, "vanityroles", rules=[{"text": "neu", "remove": True}])
    assert vanity.list_rules(42) == []


@pytest.mark.asyncio
async def test_notifications_roundtrip(server):
    await change(server, "notify", creators=[{"platform": "youtube", "creator": "@kanal", "channel": "counting", "ping_role": "VIP",
                                              "events": {"short": {"on": False}, "video": {"message": "Neu: {media.title}"}}, "exclude_words": ["Werbung"]}])
    saved = (await server.call("read", "notify"))["creators"][0]
    assert saved["creator"] == "Kanal" and saved["channel_id"] == CHANNEL and saved["ping_role"] == "500000000000000001"
    assert saved["events"]["video"] == {"on": True, "channel": None, "title": None, "message": "Neu: {media.title}"}
    assert saved["events"]["short"]["on"] is False and saved["exclude_words"] == ["werbung"]
    await change(server, "notify", creators=[{"creator": "Kanal", "enabled": False, "buttons": [{"label": "Los", "url": "{media.url}"}], "minimum_interval": 5}])
    saved = (await server.call("read", "notify"))["creators"][0]
    assert not saved["enabled"] and saved["buttons"] == [{"label": "Los", "url": "{media.url}"}] and saved["minimum_interval"] == 5
    await change(server, "notify", creators=[{"creator": saved["id"], "reset": True}])
    saved = (await server.call("read", "notify"))["creators"][0]
    assert saved["buttons"] is None and saved["events"]["video"] == {"on": True, "channel": None, "title": None, "message": None}
    await change(server, "notify", creators=[{"creator": "Kanal", "remove": True}])
    assert social_store.subs(42, platforms.kinds_of) == []


@pytest.mark.parametrize("module,changes", [
    ("vanityroles", {"rules": [{"text": "x", "role": "Admin"}]}), ("vanityroles", {"rules": [{"text": "x"}]}), ("vanityroles", {"rules": []}),
    ("vanityroles", {"rules": [{"text": "x", "role": "VIP", "guild_id": 7}]}), ("vanityroles", {"granted_message": {"message": "@everyone"}}),
    ("vanityroles", {"remove_after": 99999}), ("vanityroles", {"rules": [{"text": "weg", "remove": True}]}),
    ("notify", {"creators": [{"creator": "neu"}]}), ("notify", {"creators": [{"creator": "neu", "platform": "tiktok", "channel": "counting"}]}),
    ("notify", {"creators": [{"creator": "neu", "platform": "youtube", "channel": "fremd"}]}),
    ("notify", {"creators": [{"creator": "neu", "platform": "youtube", "channel": "counting", "events": {"clip": {"on": True}}}]}),
    ("notify", {"creators": [{"creator": "neu", "platform": "youtube", "channel": "counting", "buttons": [{"label": "x", "url": "http://a"}]}]}),
    ("notify", {"creators": [{"creator": "neu", "platform": "youtube", "channel": "counting", "events": {"video": {"message": "@here"}}}]}),
])
@pytest.mark.asyncio
async def test_unsafe_changes_are_refused(server, module, changes):
    with pytest.raises(HTTPException):
        await change(server, module, **changes)
    assert vanity.list_rules(42) == [] and social_store.subs(42, platforms.kinds_of) == []


@pytest.mark.asyncio
async def test_a_role_needs_the_right_to_give_it(server):
    await server.call("update", "vanityroles", changes={"rules": [{"text": "x", "role": "VIP"}]})
    server.perms.manage_roles = False
    with pytest.raises(HTTPException):
        await server.approve()
    assert vanity.list_rules(42) == []


def test_catalog_describes_both():
    found = dashboard.catalog()
    assert {"vanityroles", "notify"} <= found["fields"].keys() and {"vanityroles", "notify"} <= set(found["switches"])
    assert "{media.title}" in found["notify"]["placeholders"] and found["notify"]["events"]["per platform"]["tiktok"] == ["video"]
    assert social.ERRORS["rate_limited"][1]
