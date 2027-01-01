"""Connected AI: booster and invite log through the existing dashboard tool."""
from types import SimpleNamespace as NS
from unittest.mock import Mock

import discord
import pytest
from fastapi import HTTPException

from test_ai_dashboard import client  # noqa: F401  (shared fixture)
from utils import ai_dashboard as dashboard, banner_policy, boost_service as boosts, invite_service as invites

CHANNEL = "123456789012345678"


class Role:
    def __init__(self, rid, name, position, permissions=0):
        self.id, self.name, self.position, self.managed, self.mentionable = rid, name, position, False, True
        self.permissions, self.color = discord.Permissions(permissions), NS(value=0)

    def is_default(self): return False
    def __ge__(self, other): return self.position >= other.position
    def __gt__(self, other): return self.position > other.position


@pytest.fixture
def server(client, monkeypatch, tmp_path):
    monkeypatch.setattr(boosts, "DB_PATH", str(tmp_path / "boost.db"))
    monkeypatch.setattr(invites, "DB_PATH", str(tmp_path / "invite.db"))

    async def visible(_):
        return True
    monkeypatch.setattr(banner_policy, "visible", visible)
    monkeypatch.setattr(boosts, "sync_roles", Mock())
    guild, perms = client.guild, client.perms
    perms.manage_roles = perms.mention_everyone = perms.attach_files = True
    perms.administrator, perms.value = False, discord.Permissions(manage_roles=True, manage_guild=True).value
    guild.name, guild.owner_id, guild.premium_subscription_count, guild.premium_tier = "Test", 9, 3, 1
    guild.member_count = 10
    guild.premium_subscribers, guild.get_member = [], lambda _: None
    guild.roles = [Role(500000000000000001, "VIP", 1), Role(500000000000000002, "Admin", 2, 8)]
    guild.get_role = lambda rid: next((r for r in guild.roles if r.id == rid), None)
    guild.me.top_role = Role(3, "Bot", 50)
    guild.fetch_member.return_value.top_role = Role(4, "Mod", 20)
    return client


async def change(client, module, **changes):
    client.d.last_write = 0
    await client.call("update", module, changes=changes)
    await client.approve()
    return client.d


@pytest.mark.asyncio
async def test_booster_roundtrip_with_approval(server):
    await server.call("update", "booster", changes={"title": "Danke"})
    assert boosts.load(42)["card"]["title"] is None, "nothing is saved before approval"
    await server.approve()
    await change(server, "booster", enabled=True, channels=["counting"], message="Danke {user.mention}!", color="#aabbcc",
                 ping=True, ping_role="VIP", roles=["VIP"], banner="none", autodel=60)
    saved = await server.call("read", "booster")
    assert saved["channels"] == [CHANNEL] and saved["title"] == "Danke" and saved["color"] == "#AABBCC"
    assert saved["roles"] == ["500000000000000001"] == [saved["ping_role"]] and saved["enabled"] and saved["banner"] == "none"
    assert saved["stats"]["month"] == 0 and saved["boost_count"] == 3
    boosts.sync_roles.assert_called_once()
    await change(server, "booster", roles=[], title=None, banner="custom", banner_url="https://example.org/b.png")
    config = boosts.load(42)
    assert config["roles"] == [] and config["card"]["title"] is None and config["banner"] == {"mode": "custom", "url": "https://example.org/b.png"}


@pytest.mark.asyncio
async def test_invite_log_roundtrip_and_statistics(server):
    await change(server, "tracking", channel="counting", leave_enabled=True, leave_message="Tschüss {user.name}", log_bots=False)
    invites.record_join(42, 7, 1000, "invite", inviter_id=8, code="a")
    saved = await server.call("read", "tracking")
    assert saved["channel_id"] == CHANNEL and saved["leave_message"] == "Tschüss {user.name}" and saved["log_bots"] is False
    assert saved["banner"] == "cloudtix" and saved["leaderboard"][0]["net"] == 1 and saved["events"][0]["code"] == "a"


@pytest.mark.parametrize("module,changes", [
    ("booster", {"roles": ["Admin"]}), ("booster", {"message": "@everyone"}), ("booster", {"image": "http://example.org/a.png"}),
    ("booster", {"banner": "ads"}), ("booster", {"banner": "custom"}), ("booster", {"guild_id": 7}), ("booster", {"autodel": 90000}),
    ("tracking", {"channel": "fremd"}), ("tracking", {"min_account_days": 999}), ("tracking", {"color": "rot"}),
])
@pytest.mark.asyncio
async def test_unsafe_changes_are_refused(server, module, changes):
    before = boosts.load(42), invites.load(42)
    with pytest.raises(HTTPException):
        await change(server, module, **changes)
    assert (boosts.load(42), invites.load(42)) == before


@pytest.mark.asyncio
async def test_lost_permission_stops_the_approval(server):
    await server.call("update", "booster", changes={"title": "Neu"})
    server.perms.manage_guild = False
    with pytest.raises(HTTPException):
        await server.approve()
    assert boosts.load(42)["card"]["title"] is None


def test_catalog_describes_both_modules():
    found = dashboard.catalog()
    assert {"booster", "tracking"} <= found["fields"].keys() and {"booster", "tracking"} <= set(found["switches"])
    assert "{inviter.mention}" in found["event_messages"]["placeholders"]["tracking"]
