"""Connected AI: server stats in an existing Discord category, through the real storage and cog."""
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import discord
import pytest
from fastapi import HTTPException

from api.routes import server_stats as route
from cogs.events import server_stats as cog_module
from test_ai_dashboard import client  # noqa: F401  (shared fixture)
from utils import ai_dashboard as dashboard, ai_server_plan, guild_modules, server_stats_store as store

CAT, OTHER, ROLE = 700000000000000001, 700000000000000002, 500000000000000005


class Voice(discord.VoiceChannel):
    __slots__ = ()

    def __init__(self, guild, cid, name, category_id):
        self.guild, self.id, self.name, self.category_id = guild, cid, name, category_id

    members = property(lambda self: [])
    overwrites = property(lambda self: {})

    def overwrites_for(self, target):
        return discord.PermissionOverwrite()

    def permissions_for(self, member):
        return discord.Permissions.all()

    async def set_permissions(self, *args, **kwargs):
        pass

    async def edit(self, **kwargs):
        if "category" in kwargs:
            self.category_id = getattr(kwargs["category"], "id", None)
        self.name = kwargs.get("name", self.name)

    async def delete(self, **kwargs):
        self.guild.voices.pop(self.id)


@pytest.fixture
def stats(client, monkeypatch, tmp_path):  # noqa: F811
    monkeypatch.setattr(store, "DB_PATH", str(tmp_path / "stats.db"))
    premium = NS(on=True)
    monkeypatch.setattr(route.feature_gates, "has_premium_access", lambda *a, **k: premium.on)
    monkeypatch.setattr(route.bot_permissions, "allows", lambda *a, **k: True)
    monkeypatch.setattr(route.bot_permissions, "administrator", lambda *a: True)
    monkeypatch.setattr(guild_modules, "is_enabled", lambda *a: True)
    monkeypatch.setattr(guild_modules, "get_enabled", AsyncMock(return_value=True))
    guild, perms = client.guild, client.perms
    perms.move_members = True
    guild.voices = {}

    def category(cid, name):
        return NS(id=cid, name=name, type="category", category_id=None, overwrites={}, permissions_for=lambda m: perms,
                  channels=property(lambda s: []))
    guild.categories = [category(CAT, "📊・Infos"), category(OTHER, "Team")]
    for c in guild.categories:
        c.channels = []
    guild.get_channel = lambda i: guild.voices.get(i) or next((c for c in [client.channel, *guild.categories] if c.id == i), None)
    role = NS(id=ROLE, name="Team", is_default=lambda: False, permissions=NS(value=0), position=1, managed=False)
    guild.roles = [role]
    guild.get_role = lambda i: role if i == ROLE else None
    person = NS(bot=False, roles=[role], status="online")
    guild.members, guild.member_count, guild.premium_subscription_count = [person], 1, 3
    guild.default_role = NS(id=42)
    guild.me = type("Me", (NS,), {"__hash__": object.__hash__})(guild_permissions=perms, id=2)
    guild.default_role = type("Role", (NS,), {"__hash__": object.__hash__})(id=42)

    async def create(name, category=None, **kwargs):
        cid = 900000000000000000 + len(guild.voices) + 1
        guild.voices[cid] = Voice(guild, cid, name, getattr(category, "id", None))
        return guild.voices[cid]
    guild.create_voice_channel = AsyncMock(side_effect=create)
    cog = cog_module.ServerStats.__new__(cog_module.ServerStats)
    cog._locks, cog.client = {}, object()
    monkeypatch.setattr("utils.discord_updates.rename_counter", lambda channel, name, **k: channel.edit(name=name))
    client.bot.get_cog = lambda name: cog
    client.d.mode = "full"

    async def call(action="update", **kwargs):
        client.d.last_write = 0
        return await client.call(action, "server-stats", **kwargs)
    return NS(call=call, guild=guild, client=client, premium=premium,
              places=lambda: {c.name: c.category_id for c in guild.voices.values()})


@pytest.mark.asyncio
async def test_counters_go_into_an_existing_category_and_move(stats):
    result = await stats.call(changes={"humans": True, "boosts": True, "category": "infos"})
    assert result["status"] == "applied" and result["output"]["verified"]
    assert set(stats.places().values()) == {CAT} and len(stats.places()) == 2
    read = await stats.call("read")
    assert read["category"] == "📊・Infos" and read["humans"] and not read["bots"] and read["counts"]["boosts"] == 3
    await stats.call(changes={"category": "Team"})
    assert set(stats.places().values()) == {OTHER} and stats.guild.create_voice_channel.await_count == 2
    # The last change can be taken back.
    stats.client.d.last_write = 0
    await stats.client.call("undo", "server-stats", id=stats.client.d.history[0]["undo"])
    assert set(stats.places().values()) == {CAT}
    await stats.call(changes={"category": None})
    assert set(stats.places().values()) == {None}
    await stats.call(changes={"boosts": False})
    assert len(stats.places()) == 1


@pytest.mark.asyncio
async def test_nothing_happens_before_approval(stats):
    stats.client.d.mode = "ask"
    assert (await stats.call(changes={"humans": True, "category": "Infos"}))["status"] == "pending"
    assert not stats.places()
    await stats.client.approve()
    assert set(stats.places().values()) == {CAT}


@pytest.mark.asyncio
async def test_styles_and_role_counters(stats):
    await stats.call(changes={"humans": True, "styles": {"humans": {"name": "Crew", "emoji": "⭐"}},
                              "role_counters": [{"name": "Team online", "role": "Team", "emoji": "🛡️"}, {"name": "Zwei", "role": "Team"}]})
    assert {"⭐ Crew: 1", "🛡️ Team online: 1", "Zwei: 1"} == set(stats.places())
    saved = await stats.call(changes={"role_counters": [{"name": "zwei", "new_name": "Mods"}, {"name": "Team online", "remove": True}], "styles": {"humans": None}})
    assert saved["output"]["verified"]
    read = await stats.call("read")
    assert [c["name"] for c in read["role_counters"]] == ["Mods"] and read["styles"] == {}
    assert len(stats.places()) == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("changes", [
    {"category": "gibt es nicht"}, {"category": 5}, {"humans": "ja"}, {"global_servers": True}, {"styles": {"humans": {"name": "x", "emoji": "<:a:1>"}}},
    {"styles": {"global_users": None}}, {"role_counters": [{"name": "Neu"}]}, {"role_counters": [{"name": "Neu", "role": "Fehlt"}]},
    {"role_counters": [{"name": "Neu", "remove": True}]}, {"role_counters": [{"name": "Neu", "role": "Team", "channel_id": "1"}]},
])
async def test_bad_changes_are_refused_before_saving(stats, changes):
    with pytest.raises(HTTPException):
        await stats.call(changes=changes)
    assert not stats.places() and (await store.get(42))["category_id"] is None


@pytest.mark.asyncio
async def test_errors_stay_readable_for_the_ai(stats):
    stats.premium.on = False
    with pytest.raises(HTTPException) as error:
        await dashboard.checked_apply(stats.client.bot, stats.client.d, await dashboard.prepare(
            stats.client.bot, stats.client.d, dict(action="update", module="server-stats", changes={"online": True})))
    assert error.value.detail.startswith("Dashboard: Premium required")
    stats.guild.categories[0].channels = [NS(id=i) for i in range(50)]
    with pytest.raises(HTTPException) as error:
        await dashboard.checked_apply(stats.client.bot, stats.client.d, await dashboard.prepare(
            stats.client.bot, stats.client.d, dict(action="update", module="server-stats", changes={"humans": True, "category": "Infos"})))
    assert error.value.detail == "Dashboard: Discord category is full"


@pytest.mark.asyncio
async def test_plan_accepts_a_category_created_one_step_earlier(stats):
    settings = dict(kind="settings", module="server-stats", changes={"humans": True, "category": "Zahlen"})
    with pytest.raises(HTTPException):
        await ai_server_plan.prepare(stats.client.bot, stats.client.d, {"steps": [settings]})
    plan = await ai_server_plan.prepare(stats.client.bot, stats.client.d, {"steps": [dict(kind="category", name="Zahlen"), settings]})
    assert plan["steps"][1] == settings


def test_catalog_explains_server_stats():
    data = dashboard.catalog()
    assert set(data["server_stats"]["counters"]) == set(store.LOCAL_KINDS)
    assert data["fields"]["server-stats"]["category"] == "discord_category"
