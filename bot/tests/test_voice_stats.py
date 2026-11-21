import asyncio
import sqlite3
from types import SimpleNamespace

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
import pytest

from api.routes import voice_stats as routes
from api.routes.guilds import GuildModuleUpdate, update_guild_module_state
from cogs.events import voice_stats
from utils import guild_modules, voice_stats_store as store

GUILD = 111111111111111111
OWNER = 222222222222222222
MEMBER = 333333333333333333
BOT = 444444444444444444
CHANNEL = 555555555555555555
SECOND = 666666666666666666
AFK = 777777777777777777
START = 1_800_000_000_000


@pytest.fixture
def storage(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "DB_PATH", str(tmp_path / "voice_stats.db"))
    monkeypatch.setattr(guild_modules, "DB_PATH", str(tmp_path / "settings.db"))
    monkeypatch.setattr(guild_modules, "_loaded", False)
    monkeypatch.setattr(guild_modules, "_disabled", set())
    monkeypatch.setattr(guild_modules, "_opted_in", set())


def test_clipping_live_checkpoints_peak_and_scope(storage):
    store.initialize()
    a = store.Session(OWNER, CHANNEL, START - 1000, START + 5000)
    b = store.Session(MEMBER, SECOND, START + 3000, START + 8000)
    other = store.Session(OWNER, CHANNEL, START, START + 10000)
    store.checkpoint([(GUILD, a), (GUILD, b), (GUILD + 1, other)])
    live = b._replace(end_ms=START + 12000)
    report = store.summarize(GUILD, START, START + 10000, START + 11000, (live,))
    assert report["total_ms"] == report["trend"][0]["ms"] == 12000
    assert report["session_count"] == 2
    assert (report["peak"], report["peak_at"]) == (2, START + 3000)
    assert report["channels"][0]["id"] == str(SECOND)
    assert report["members"][0]["id"] == str(MEMBER)
    detail = store.summarize(GUILD, START, START + 10000, START + 11000, (live,), MEMBER, SECOND)
    assert detail["total_ms"] == detail["longest_ms"] == detail["recent"][0]["ms"] == 7000
    assert detail["unique_members"] == 1
    store.checkpoint([], START + 5000)
    assert store.summarize(GUILD, START, START + 10000, START + 11000, ())["session_count"] == 1


def fake_guild():
    people = {
        uid: SimpleNamespace(id=uid, bot=uid == BOT, display_name=name, name=name.lower(),
                             guild_permissions=SimpleNamespace(administrator=False))
        for uid, name in ((OWNER, "Alex"), (MEMBER, "Beispiel"), (BOT, "Musikbot"))
    }
    guild = SimpleNamespace(id=GUILD, owner_id=OWNER, afk_channel=None, stage_channels=[],
                            unavailable=False, get_member=people.get)
    for member in people.values():
        member.guild = guild
    channel = SimpleNamespace(id=CHANNEL, name="Lounge", members=[people[OWNER], people[BOT]])
    second = SimpleNamespace(id=SECOND, name="Gaming", members=[])
    afk = SimpleNamespace(id=AFK, name="AFK", members=[people[MEMBER]])
    guild.afk_channel = afk
    guild.voice_channels = [channel, second, afk]
    return guild, people, channel, second, afk


def test_gateway_toggle_changes_bot_and_afk_exclusions_and_restart(storage, monkeypatch):
    async def exercise():
        guild, people, channel, second, afk = fake_guild()
        bot = SimpleNamespace(guilds=[guild], get_guild=lambda _: guild, wait_until_ready=lambda: asyncio.sleep(999))
        clock = START
        monkeypatch.setattr(voice_stats, "now_ms", lambda: clock)
        stats = voice_stats.VoiceStats(bot)
        try:
            await guild_modules.load()
            assert not await guild_modules.get_enabled(GUILD, "voice-stats")
            await stats.on_ready()
            await stats.on_voice_state_update(people[OWNER], SimpleNamespace(channel=None), SimpleNamespace(channel=channel))
            assert not stats.active
            await stats.configure(guild, True)
            assert set(stats.active[GUILD]) == {OWNER}
            clock += 2000
            for uid, before, after in [(BOT, channel, second), (MEMBER, afk, second), (OWNER, channel, second)]:
                await stats.on_voice_state_update(people[uid], SimpleNamespace(channel=before), SimpleNamespace(channel=after))
            clock += 3000
            await stats.on_disconnect()
            assert not stats.active
            await stats.flush(clock)
            result = store.summarize(GUILD, START, clock, clock, ())
            assert result["total_ms"] == 8000
            assert result["session_count"] == 3
            assert result["peak"] == 2
            clock += 10000
            await stats.on_resumed()
            assert set(stats.active[GUILD]) == {OWNER}
            assert stats.active[GUILD][OWNER][1] == clock
            await stats.configure(guild, False)
            guild_modules._opted_in.clear()
            await guild_modules.refresh_opt_in("voice-stats")
            assert not guild_modules.is_enabled(GUILD, "voice-stats")
            assert not stats.active
        finally:
            stats.cog_unload()

    asyncio.run(exercise())


def test_guild_without_afk_channel_counts_voice_activity(storage, monkeypatch):
    async def exercise():
        guild, people, channel, second, afk = fake_guild()
        guild.afk_channel = None
        bot = SimpleNamespace(guilds=[guild], get_guild=lambda _: guild, wait_until_ready=lambda: asyncio.sleep(999))
        monkeypatch.setattr(voice_stats, "now_ms", lambda: START)
        stats = voice_stats.VoiceStats(bot)
        try:
            await guild_modules.load()
            await stats.on_ready()
            await stats.configure(guild, True)
            assert set(stats.active[GUILD]) == {OWNER, MEMBER}
            await stats.on_voice_state_update(people[MEMBER], SimpleNamespace(channel=afk), SimpleNamespace(channel=second))
            assert stats.active[GUILD][MEMBER][0] == SECOND
        finally:
            stats.cog_unload()
    asyncio.run(exercise())


def test_http_rejects_nonadmins_and_only_reads_selected_guild(storage, monkeypatch):
    guild, _, _, _, _ = fake_guild()
    monkeypatch.setattr(routes.guild_owner, "initialize", lambda: None)
    monkeypatch.setattr(routes.guild_owner, "is_assigned", lambda *_: False)
    monkeypatch.setattr(voice_stats, "now_ms", lambda: START + 10_000)
    app = FastAPI()
    app.include_router(routes.router, prefix="/voice-stats")

    @app.middleware("http")
    async def actor(request, call_next):
        if who := request.headers.get("test-user"):
            request.state.trusted_actor = {"service": "bff", "actor": who}
        return await call_next(request)

    @app.patch("/guilds/{guild_id}/modules/voice-stats")
    async def update(guild_id: int, body: GuildModuleUpdate, request: Request):
        return await update_guild_module_state(guild_id, "voice-stats", body, request, bot)

    async def initialized():
        return None

    async def configure(g, enabled):
        assert g is guild
        return await guild_modules.set_enabled(g.id, "voice-stats", enabled)

    cog = SimpleNamespace(lock=asyncio.Lock(), active={}, initialize=initialized,
                          snapshot=lambda *_: (), configure=configure)
    bot = SimpleNamespace(get_guild=lambda gid: guild if gid == GUILD else None, get_cog=lambda _: cog)
    app.dependency_overrides[routes.get_bot] = lambda: bot
    store.initialize()
    store.checkpoint([(GUILD, store.Session(MEMBER, CHANNEL, START, START + 8000)),
                      (GUILD + 1, store.Session(MEMBER, SECOND, START, START + 9000))])
    path = f"/voice-stats/{GUILD}"
    toggle = f"/guilds/{GUILD}/modules/voice-stats"
    admin = {"test-user": str(OWNER)}
    viewer = {"test-user": str(MEMBER)}
    with TestClient(app) as client:
        assert client.get(path).status_code == 401
        assert client.get(path, headers=viewer).status_code == 403
        assert client.get(path, headers=admin).status_code == 409
        assert client.patch(toggle, json={"enabled": True}, headers=viewer).status_code == 403
        assert client.patch(toggle, json={"enabled": True}, headers=admin).json()["enabled"] is True
        got = client.get(path, headers=admin, params={"search": "BEISPIEL", "period": "day"})
        assert got.status_code == 200
        assert got.headers["cache-control"] == "private, no-store"
        assert got.json()["total_ms"] == 8000
        assert got.json()["members"][0]["id"] == str(MEMBER)
        assert client.get(path, headers=admin, params={"user_id": str(BOT)}).status_code == 404
        assert client.get(f"/voice-stats/{GUILD + 1}", headers=admin).status_code == 404
        assert client.get(path, headers=admin, params={"period": "custom", "from_ms": 0, "to_ms": 5}).status_code == 422
        assert client.patch(toggle, json={"enabled": False}, headers=admin).json()["enabled"] is False
        assert client.get(path, headers=admin).status_code == 409
    with sqlite3.connect(store.DB_PATH) as db:
        assert db.execute("SELECT count(*) FROM voice_stats_sessions WHERE guild_id = ?", (GUILD,)).fetchone()[0] == 1
