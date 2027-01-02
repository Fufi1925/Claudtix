"""Discord's own name styles: only what Discord confirms counts as applied."""
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import discord
import pytest
import pytest_asyncio
from fastapi import HTTPException

from api.routes import design, guilds
from utils import ai_behaviour, ai_design, feature_gates, guild_design as store, guild_settings, name_style

GUILD, OWNER, BOT = 1530378233579704370, 1303627964734246944, 1530349205372145715
PINK = {"font": "sakura", "effect": "gradient", "colors": ["#FF69B4", "#FFFFFF"]}


class Refused(discord.HTTPException):
    def __init__(self, status, text=""):
        self.status, self.text, self.code = status, text, 50035
        Exception.__init__(self, text)


class Http:
    """Discord's side: one member per server, as the real endpoint answers."""
    def __init__(self):
        self.member, self.calls, self.fail, self.ignore = {"display_name_styles": None}, [], None, False

    async def request(self, route, *, json, reason=None):
        self.calls.append((route.method, route.path, json))
        if self.fail:
            raise self.fail
        if not self.ignore:
            font = json["display_name_font_id"]
            self.member["display_name_styles"] = None if font is None else {
                "font_id": font, "effect_id": json["display_name_effect_id"], "colors": json["display_name_colors"]}
        return dict(self.member)

    async def get_member(self, guild_id, user_id):
        return dict(self.member)


class Me:
    id, name, nick, guild_avatar, guild_banner = BOT, "CloudTIX", None, None, None
    guild_permissions = NS(change_nickname=True)
    display_avatar = NS(url="https://cdn.example/a.png")

    @property
    def display_name(self):
        return self.nick or self.name

    async def edit(self, **kw):
        if "nick" in kw:
            self.nick = kw["nick"]
        return self


@pytest_asyncio.fixture
async def world(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "db").mkdir()
    guild_settings.invalidate()
    name_style._refused.clear()
    import aiosqlite
    db = await aiosqlite.connect("db/guild_design.db")
    await store.ensure_schema(db)
    monkeypatch.setattr(design, "_db", AsyncMock(return_value=db))
    monkeypatch.setattr(design.feature_audit, "log_action", AsyncMock())
    monkeypatch.setattr(feature_gates, "has_premium_access", lambda *a, **k: True)
    guild = NS(id=GUILD, name="Server", owner_id=OWNER, icon=None, me=Me())
    bot = NS(http=Http(), user=NS(id=BOT), get_guild=lambda gid: guild if gid == GUILD else None)
    yield NS(bot=bot, guild=guild, db=db, http=bot.http,
             save=lambda **data: design.save_design(GUILD, {"actor": str(OWNER), **data}, None, bot), read=lambda: design.get_design(GUILD, str(OWNER), bot))
    await db.close()


def test_the_twelve_fonts_and_seven_effects():
    assert len(name_style.FONTS) == 12 and len({number for number, _ in name_style.FONTS.values()}) == 12
    assert len(name_style.EFFECTS) == 7 and name_style.FONTS["ggsans"][0] == 11 and name_style.FONTS["tempo"][0] == 12
    # Discord retired these, they must never be offered.
    assert not {1, 2, 5, 9} & {number for number, _ in name_style.FONTS.values()}
    for wrong in ({"font": "bangers", "effect": "solid", "colors": ["#FFFFFF"]}, {**PINK, "colors": ["#FFFFFF"]}, {**PINK, "colors": ["red", "blue"]},
                  {**PINK, "extra": 1}, "sakura", {**PINK, "font": ["x"]}):
        with pytest.raises(name_style.StyleError):
            name_style.clean(wrong)


@pytest.mark.asyncio
async def test_a_style_reaches_discord_and_is_read_back(world):
    answer = await world.save(name_style=PINK)
    assert world.http.calls == [("PATCH", "/guilds/{guild_id}/members/@me", {"display_name_font_id": 3, "display_name_effect_id": 2, "display_name_colors": [0xFF69B4, 0xFFFFFF]})]
    assert answer["name_style"]["value"] == PINK and answer["sync"]["fields"]["name_style"] == "ok" and answer["warning"] is None
    world.http.member["display_name_styles"] = None  # Somebody removed it elsewhere.
    assert (await world.read())["sync"]["fields"]["name_style"] == "differs"
    assert (await world.save(name_style=None))["sync"]["fields"]["name_style"] == "ok"
    assert world.http.calls[-1][2] == {"display_name_font_id": None, "display_name_effect_id": None, "display_name_colors": None}


@pytest.mark.asyncio
async def test_ignored_or_refused_styles_are_never_saved(world):
    world.http.ignore = True
    with pytest.raises(HTTPException) as error:
        await world.save(name_style=PINK)
    assert error.value.status_code == 400 and "did not apply" in error.value.detail
    world.http.ignore, world.http.fail = False, Refused(400, "In display_name_font_id: not valid")
    with pytest.raises(HTTPException):
        await world.save(name_style=PINK)
    info = (await world.read())["name_style"]
    assert info["value"] is None and [f["key"] for f in info["fonts"] if not f["available"]] == ["sakura"] and all(e["available"] for e in info["effects"])
    world.http.fail = Refused(429)
    with pytest.raises(HTTPException, match="overloaded"):
        await world.save(name_style={**PINK, "font": "modern"})
    assert name_style.available("font", "modern")


@pytest.mark.asyncio
async def test_a_refused_style_does_not_lose_the_name(world):
    world.http.fail = Refused(400, "display_name_colors")
    answer = await world.save(nickname="Helfer", name_style=PINK)
    assert answer["current"]["nickname"] == "Helfer" and answer["nickname"] == "Helfer" and answer["warning"]["en"].startswith("Discord refused")
    assert answer["name_style"]["value"] is None


@pytest.mark.asyncio
async def test_former_unicode_names_stay_until_a_real_style_is_chosen(world):
    old = {"font": "bold", "effect": "glow", "color": "#FF0000", "preview_font": "chicle", "secondary_color": "#00FF00"}
    await store.save(world.db, GUILD, nickname="Bot", display_name_style=old)
    world.guild.me.nick = store.render_name("Bot", "bold")
    info = await world.read()
    assert info["unicode_name"] is True and info["editable_nickname"] == "Bot" and info["sync"]["fields"]["nickname"] == "ok" and info["setup"]["configured"]
    assert info["name_style"]["value"] is None and info["name_style"]["suggested"] == {"font": "jellybean", "effect": "gradient", "colors": ["#FF0000", "#00FF00"]}
    assert world.http.calls == [] and world.guild.me.nick != "Bot"  # Opening the page changes nothing.
    info = await world.save(name_style=info["name_style"]["suggested"])
    assert world.guild.me.nick == "Bot" and info["unicode_name"] is False and info["name_style"]["suggested"] is None


@pytest.mark.asyncio
async def test_reset_and_setup(world):
    await world.save(nickname="Helfer", name_style=PINK)
    await design.save_setup(GUILD, {"actor": str(OWNER), "step": "images"}, world.bot)
    with pytest.raises(HTTPException) as error:
        await design.save_setup(GUILD, {"actor": "5", "done": True}, world.bot)
    assert error.value.status_code == 403
    info = await design.reset_design(GUILD, {"actor": str(OWNER)}, world.bot)
    assert info["name_style"]["value"] is None and world.http.member["display_name_styles"] is None and info["setup"]["step"] == "images"


@pytest.mark.asyncio
async def test_connected_ai_uses_the_same_rules(world, monkeypatch):
    member = NS(id=OWNER)
    style = ai_design.resolve(world.guild, member, "design_style", {**PINK, "colors": ["#ff69b4", "#ffffff"]})
    await ai_design.apply(world.bot, world.guild, member, {"nickname": "Helfer", "name_style": style})
    state = await ai_design.snapshot(world.bot, world.guild, member)
    assert state["nickname"] == "Helfer" and state["name_style"] == PINK and state["warnings"] == []
    with pytest.raises(HTTPException) as error:
        await ai_design.apply(world.bot, world.guild, NS(id=5), {"nickname": "Fremd"})
    assert error.value.status_code == 403
    assert ai_behaviour.FIELDS["warn_action"] == ["none", "mute", "kick", "ban"] and "dj_role" in ai_behaviour.FIELDS
    assert ai_behaviour.resolve(world.guild, member, "setting_color", "#5865f2") == "5865F2"


@pytest.mark.asyncio
async def test_settings_api_checks_everything_before_it_writes(world, monkeypatch):
    prefixes = {}
    monkeypatch.setattr(guilds, "get_guild_prefix", AsyncMock(side_effect=lambda gid: NS(prefix=prefixes.get(gid, ">"))))
    monkeypatch.setattr(guilds, "update_guild_prefix", AsyncMock(side_effect=lambda gid, data: prefixes.update({gid: data.prefix})))
    monkeypatch.setattr("utils.feature_audit.log_action", AsyncMock())
    monkeypatch.setattr("utils.command_catalog.command_names", lambda bot: ["ban", "fun"])
    world.guild.get_channel = lambda cid: None
    first = await guilds.get_guild_behaviour(GUILD, world.bot)
    assert first["setup"]["configured"] is False and first["setup"]["done"] is False and first["commands"] == ["ban", "fun"]
    for wrong in ({"prefix": "a b"}, {"mod_log_channel": "1" * 18}, {"disabled_commands": "nope"}):
        with pytest.raises(HTTPException) as error:
            await guilds.patch_guild_behaviour(GUILD, {"compact_embeds": True, "prefix": "!", **wrong}, world.bot)
        assert error.value.status_code == 400
    assert prefixes == {} and not (await guild_settings.load(GUILD, force=True))["compact_embeds"]
    answer = await guilds.patch_guild_behaviour(GUILD, {"actor": "1", "compact_embeds": True, "prefix": "!", "disabled_commands": "fun"}, world.bot)
    values = {entry["key"]: entry["value"] for entry in answer["settings"]}
    assert answer["prefix"] == "!" and values["compact_embeds"] is True and values["disabled_commands"] == "fun" and answer["setup"]["configured"]
    answer = await guilds.patch_guild_behaviour(GUILD, {"compact_embeds": None, "prefix": None}, world.bot)
    assert answer["prefix"] == ">" and answer["setup"]["configured"]  # Reset, but nobody is sent through the setup again.
    assert (await guilds.patch_behaviour_setup(GUILD, {"done": True}))["done"] is True


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-q"]))
