"""Every setting of the settings tab acts in Discord, survives a restart and can be reset."""
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, patch

import aiosqlite
import discord
import pytest
import pytest_asyncio

from cogs.events import guild_settings_enforcement as rules
from utils import guild_settings as settings, message_style as style

GUILD, OTHER = 1530378233579704370, 1530742522589089952
OWNER, ADMIN, MOD, MEMBER = 11, 12, 13, 14


@pytest_asyncio.fixture(autouse=True)
async def storage(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "db").mkdir()
    settings.invalidate()
    settings._versions.clear()
    rules._last_command.clear()


def rights(**given):
    return NS(**{key: given.get(key, False) for key in ("administrator", "manage_messages", "manage_guild", "moderate_members", "kick_members", "ban_members")})


def person(pid, *, position=1, **given):
    return NS(id=pid, mention=f"<@{pid}>", guild_permissions=rights(**given), top_role=position, roles=[], voice=None,
              timeout=AsyncMock(), kick=AsyncMock(), ban=AsyncMock())


def server(*members):
    found = {member.id: member for member in members}
    me = person(99, position=50, moderate_members=True, kick_members=True, ban_members=True)
    return NS(id=GUILD, owner_id=OWNER, me=me, get_member=found.get, get_channel=lambda cid: None, get_role=lambda rid: None)


# ── storage ──────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_values_survive_a_restart_and_stay_on_their_server():
    await settings.set_values(GUILD, {"embed_color": "#5865f2", "command_cooldown": 5, "compact_embeds": True})
    settings.invalidate()  # A restart or a new deployment starts with an empty cache.
    await settings.load_all()
    assert settings.get(GUILD, "embed_color") == "5865F2" and settings.get_int(GUILD, "command_cooldown") == 5
    assert await settings.load(OTHER) == settings.DEFAULTS


@pytest.mark.asyncio
async def test_old_rows_keep_their_meaning():
    async with aiosqlite.connect(settings.DB_PATH) as db:
        await db.execute("CREATE TABLE guild_extra_settings (guild_id INTEGER PRIMARY KEY, delete_command_messages INTEGER, mention_prefix_response INTEGER, same_voice_only INTEGER)")
        await db.execute("INSERT INTO guild_extra_settings VALUES (?, 1, 0, 1)", (GUILD,))
        await settings._ensure_table(db)
        for key, value in (("max_queue_size", "50"), ("ignore_bots", "false"), ("dj_role", "")):
            await db.execute("INSERT INTO guild_behaviour VALUES (?, ?, ?)", (GUILD, key, value))
        # Stored with every save in the past, nobody chose it.
        await db.execute("INSERT INTO guild_behaviour VALUES (?, 'max_queue_size', '100')", (OTHER,))
        await db.commit()
    values = await settings.load(GUILD)
    assert values["delete_command_messages"] is True and values["mention_prefix_response"] is False and values["queue_limit"] == 50
    assert (await settings.load(OTHER))["queue_limit"] == 0
    # Switching off or restoring the default must win against the old table.
    await settings.set_values(GUILD, {"delete_command_messages": False, "mention_prefix_response": None})
    settings.invalidate()
    values = await settings.load(GUILD)
    assert values["delete_command_messages"] is False and values["mention_prefix_response"] is True


@pytest.mark.asyncio
async def test_wrong_values_write_nothing():
    for patch_ in ({"command_cooldown": 61}, {"command_cooldown": True}, {"dm_mod_actions": "true"}, {"warn_action": "explode"}, {"embed_color": "red"},
                   {"dj_role": "abc"}, {"unknown": 1}):
        with pytest.raises(settings.SettingError):
            await settings.set_values(GUILD, {"compact_embeds": True, **patch_})
    with pytest.raises(settings.SettingError, match="Unknown command: nonsense"):
        settings.clean({"disabled_commands": "ban, nonsense"}, commands={"ban"})
    assert await settings.load(GUILD, force=True) == settings.DEFAULTS
    assert settings.clean({"ignore_bots": True}) == {}  # Retired switches do not break an old dashboard.


@pytest.mark.asyncio
async def test_a_storage_failure_is_not_remembered_as_defaults():
    await settings.set_values(GUILD, {"compact_embeds": True})
    settings.invalidate()
    with patch.object(settings.aiosqlite, "connect", side_effect=OSError("down")):
        assert (await settings.load(GUILD))["compact_embeds"] is False
        with pytest.raises(OSError):
            await settings.load(GUILD, force=True)
    assert (await settings.load(GUILD))["compact_embeds"] is True


@pytest.mark.asyncio
async def test_setup_progress_belongs_to_server_and_module():
    assert (await settings.setup_state(GUILD, "settings"))["done"] is False and not await settings.has_rows(GUILD)
    await settings.save_setup(GUILD, "settings", step="moderation")
    assert (await settings.setup_state(GUILD, "settings"))["step"] == "moderation"
    await settings.save_setup(GUILD, "settings", done=True)
    settings.invalidate()
    assert (await settings.setup_state(GUILD, "settings"))["done"] is True
    assert (await settings.setup_state(GUILD, "design"))["done"] is False and (await settings.setup_state(OTHER, "settings"))["done"] is False
    with pytest.raises(settings.SettingError):
        await settings.save_setup(GUILD, "settings", step="images")


# ── commands ─────────────────────────────────────────────────────────


def context(author, name="ping", *, args=(), **kwargs):
    guild = server(author, *[arg for arg in args if hasattr(arg, "guild_permissions")])
    return NS(guild=guild, author=author, command=NS(qualified_name=name, clean_params={"user": 0, "reason": 0}), args=args, kwargs=kwargs, interaction=None,
              message=NS(delete=AsyncMock()))


@pytest.mark.asyncio
async def test_disabled_commands_and_waiting_time():
    await settings.set_values(GUILD, {"disabled_commands": "fun, kick", "command_cooldown": 10})
    with pytest.raises(rules.SettingsBlocked, match="disabled"):
        await rules.guild_settings_check(context(person(MEMBER), "fun slots"))
    assert await rules.guild_settings_check(context(person(MEMBER)))
    with pytest.raises(rules.SettingsBlocked, match="Slow down"):
        await rules.guild_settings_check(context(person(MEMBER)))
    assert await rules.guild_settings_check(context(person(MOD, manage_messages=True)))
    assert await rules.guild_settings_check(context(person(MOD, manage_messages=True)))


@pytest.mark.asyncio
async def test_slash_only_commands_follow_the_same_rules():
    @discord.app_commands.command(name="radio", description="x")
    async def radio(interaction):
        pass
    await settings.set_values(GUILD, {"disabled_commands": "radio"})
    answer = AsyncMock()
    interaction = NS(type=discord.InteractionType.application_command, command=radio, guild_id=GUILD, user=person(MEMBER), response=NS(send_message=answer))
    assert await rules.interaction_check(interaction) is False and answer.await_args.kwargs["ephemeral"]
    await settings.set_values(GUILD, {"disabled_commands": ""})
    assert await rules.interaction_check(interaction) is True


@pytest.mark.asyncio
async def test_command_message_is_removed_only_when_wanted():
    cog = rules.GuildSettingsEnforcement(NS())
    ctx = context(person(MEMBER))
    await cog.on_command_completion(ctx)
    ctx.message.delete.assert_not_awaited()
    await settings.set_values(GUILD, {"delete_command_messages": True, "delete_command_delay": 7})
    await cog.on_command_completion(ctx)
    ctx.message.delete.assert_awaited_once_with(delay=7)


# ── moderation ───────────────────────────────────────────────────────


@pytest.fixture
def discord_people(monkeypatch):
    monkeypatch.setattr(rules.discord, "Member", NS)


@pytest.mark.asyncio
async def test_reason_and_staff_protection_see_the_real_arguments(discord_people):
    await settings.set_values(GUILD, {"require_reason_moderation": True})
    target, admin = person(MEMBER), person(ADMIN, administrator=True)
    with pytest.raises(rules.SettingsBlocked, match="requires a reason"):
        await rules.moderation_guard(context(person(MOD), "ban", args=(target,), reason=None))
    await rules.moderation_guard(context(person(MOD), "ban", args=(target,), reason="Spam"))
    with pytest.raises(rules.SettingsBlocked, match="protected"):
        await rules.moderation_guard(context(person(MOD), "ban", args=(admin,), reason="Spam"))
    await rules.moderation_guard(context(person(OWNER), "ban", args=(admin,), reason="Spam"))
    await settings.set_values(GUILD, {"protect_admin_roles": False})
    await rules.moderation_guard(context(person(MOD), "ban", args=(admin,), reason="Spam"))


@pytest.mark.asyncio
async def test_warning_limit_punishes():
    member = person(MEMBER)
    guild = server(member)
    assert await rules.escalate(None, guild, member, 9) is None
    await settings.set_values(GUILD, {"warn_threshold": 3, "warn_action": "mute", "warn_mute_minutes": 30})
    assert await rules.escalate(None, guild, member, 2) is None
    assert "timeout" in await rules.escalate(None, guild, member, 3)
    assert member.timeout.await_args.args[0].total_seconds() == 1800
    await settings.set_values(GUILD, {"warn_action": "ban"})
    assert "banned" in await rules.escalate(None, guild, member, 4)
    admin = person(ADMIN, administrator=True)
    assert "may not punish" in await rules.escalate(None, guild, admin, 4)
    admin.ban.assert_not_awaited()


@pytest.mark.asyncio
async def test_member_notice_can_be_switched_off(monkeypatch):
    from utils import moderation_notices as notices
    sent = AsyncMock(return_value="sent")
    monkeypatch.setattr("utils.dm_delivery.send_urgent", sent)
    monkeypatch.setattr(notices, "banner_url", AsyncMock(return_value="https://example.com/a.gif"))
    guild, user = NS(id=GUILD, name="Server"), NS(id=MEMBER, bot=False)
    assert await notices.notify(None, user, guild, "warn", reason="Spam") == "sent"
    await settings.set_values(GUILD, {"dm_mod_actions": False})
    assert await notices.notify(None, user, guild, "warn", reason="Spam") is None
    assert await notices.notify(None, user, guild, "honeypot") == "sent"


@pytest.mark.asyncio
async def test_moderation_log_writes_once():
    channel = NS(id=77 << 50, send=AsyncMock())
    guild = server(person(MEMBER))
    guild.get_channel = lambda cid: channel if cid == channel.id else None
    logs = NS(_log_destination=AsyncMock(return_value=None))
    cog = rules.GuildSettingsEnforcement(NS(get_cog=lambda name: logs))
    event = NS(guild=guild, action="ban", source="http", user_id=MEMBER, moderator=person(MOD), reason="Spam", until=None, count=None)
    assert await cog.write_log(event) is False
    await settings.set_values(GUILD, {"mod_log_channel": str(channel.id)})
    assert await cog.write_log(event) is True
    text = str(channel.send.await_args.kwargs["view"].to_components())
    assert f"<@{MEMBER}>" in text and "Spam" in text
    assert await cog.write_log(NS(**{**vars(event), "source": "audit"})) is False
    logs._log_destination.return_value = (channel, {})
    assert await cog.write_log(event) is False


# ── messages and music ───────────────────────────────────────────────


@pytest.mark.asyncio
async def test_colour_short_form_and_footer_change_the_message():
    embed = {"title": "Banned", "description": "Done", "thumbnail": {"url": "https://x/a.png"}, "footer": {"text": "Requested by Alex"}, "color": 0xFF0000}
    def card(**kwargs):
        return style.convert({"embeds": [embed]}, look=settings.message_look(GUILD), **kwargs)[0]["components"][0]
    plain = card()
    assert plain["accent_color"] == style.GREY and "Requested by Alex" in str(plain) and "a.png" in str(plain)
    await settings.set_values(GUILD, {"embed_color": "5865F2", "show_command_footer": False})
    changed = card()
    assert changed["accent_color"] == 0x5865F2 and "Requested" not in str(changed) and "a.png" in str(changed)
    await settings.set_values(GUILD, {"compact_embeds": True, "show_command_footer": True})
    short = card()
    assert "a.png" not in str(short) and "Requested" not in str(short) and "Done" in str(short)
    assert short["components"][-1]["type"] != 14
    assert card(dm=True) == style.convert({"embeds": [embed]}, dm=True)[0]["components"][0]
    with style.own_design():  # Cards a server designed itself keep everything.
        assert "a.png" in str(card())


@pytest.mark.asyncio
async def test_music_rules():
    from cogs.commands.music import control_problem
    room, role = NS(id=5), NS(id=66 << 50, name="DJ")
    player = NS(guild=NS(id=GUILD, get_role=lambda rid: role if rid == role.id else None), channel=room)
    listener = person(MEMBER)
    assert "same voice channel" in await control_problem(listener, player)
    listener.voice = NS(channel=room)
    assert await control_problem(listener, player) is None
    await settings.set_values(GUILD, {"dj_role": str(role.id)})
    assert "DJ" in await control_problem(listener, player)
    assert await control_problem(listener, player, control=False) is None
    listener.roles = [role]
    assert await control_problem(listener, player) is None
    await settings.set_values(GUILD, {"same_voice_only": False})
    listener.voice = None
    assert await control_problem(listener, player) is None


def test_every_setting_is_used_somewhere():
    """No decorative switch again: each key appears in the code that acts on it."""
    from pathlib import Path
    root = Path(rules.__file__).resolve().parents[2]
    places = ["cogs/events/guild_settings_enforcement.py", "cogs/commands/music.py", "core/universitybot.py", "utils/moderation_notices.py"]
    code = "".join((root / place).read_text(encoding="utf-8").split('from __future__', 1)[-1] for place in places)
    look = (root / "utils/guild_settings.py").read_text(encoding="utf-8").split("def message_look", 1)[1].split("\ndef ", 2)[0:2]
    for setting in settings.SETTINGS:
        assert f'"{setting.key}"' in code or f'"{setting.key}"' in "".join(look) + (root / "utils/guild_settings.py").read_text(encoding="utf-8").split("def protected", 1)[1][:600], setting.key


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-q"]))
