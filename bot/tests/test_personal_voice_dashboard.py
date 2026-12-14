#!/usr/bin/env python3
"""Offline regression checks for personal Voice API: no Discord login or writes."""
import asyncio
import os
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch, AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import HTTPException
from api.routes import personal_voice as voice


GUILD = 1530378233579704370
OWNER = 111111111111111111
OTHER = 222222222222222222
FIRST = 333333333333333333
SECOND = 444444444444444444
MEMBER = 555555555555555555


class Channel:
    def __init__(self, cid, name, members=None):
        self.id = cid
        self.name = name
        self.category = None
        self.position = 0
        self.members = members or []
        self.can_view = True
        self.can_connect = True

    def permissions_for(self, _):
        return SimpleNamespace(view_channel=self.can_view, connect=self.can_connect)


class Member:
    def __init__(self, is_bot=False):
        self.id = MEMBER
        self.name = "Member"
        self.display_name = "Member"
        self.display_avatar = SimpleNamespace(url="https://cdn.discordapp.com/avatars/1/abc.png")
        self.bot = is_bot
        self.voice = None
        self.move_to = AsyncMock()
        self.edit = AsyncMock()


def setup(is_bot=False):
    person = Member(is_bot)
    source = Channel(FIRST, "Talk 1", [person])
    destination = Channel(SECOND, "Talk 2")
    person.voice = SimpleNamespace(channel=source, mute=False, self_mute=False, deaf=False, self_deaf=False)
    me = SimpleNamespace(
        guild_permissions=SimpleNamespace(move_members=True, mute_members=True)
    )
    guild = SimpleNamespace(
        id=GUILD, name="Testserver", unavailable=False,
        me=me, voice_channels=[source, destination],
        get_member=lambda member_id: person if member_id == MEMBER else None,
        get_channel=lambda channel_id: {FIRST: source, SECOND: destination}.get(channel_id),
    )
    bot = SimpleNamespace(get_guild=lambda gid: guild if gid == GUILD else None)
    req = SimpleNamespace(state=SimpleNamespace(trusted_actor={"service": "bff", "actor": str(OWNER)}))
    return req, bot, guild, person, source, destination


def raises(code, fn):
    try:
        fn()
    except HTTPException as exc:
        assert exc.status_code == code, (exc.status_code, code)
        return
    raise AssertionError(f"Expected HTTP {code}")


async def main():
    with patch.dict(os.environ, {"PERSONAL_VOICE_GUILD_ID": str(GUILD),
                                 "PERSONAL_VOICE_OWNER_ID": str(OWNER),
                                 "OWNER_IDS": f"{OWNER},{OTHER}"}, clear=False):
        req, bot, guild, person, source, destination = setup()
        assert voice._scope(req, bot, GUILD) is guild
        raises(404, lambda: voice._scope(req, bot, SECOND))
        assert voice._snapshot(guild)["channels"][0]["members"][0]["name"] == "Member"

        req.state.trusted_actor = {"service": "bff", "actor": str(OTHER)}
        raises(403, lambda: voice._scope(req, bot, GUILD))
        req.state.trusted_actor = {"service": "bff", "actor": str(OWNER)}

        with patch.object(voice.discord, "VoiceChannel", Channel):
            moved = await voice.personal_voice_action(
                GUILD, MEMBER, voice.VoiceAction(action="move", channel_id=str(SECOND)), req, bot
            )
            assert moved["ok"] is True
            person.move_to.assert_awaited_once_with(
                destination, reason="CloudTIX Personal Voice Dashboard"
            )
            muted = await voice.personal_voice_action(
                GUILD, MEMBER, voice.VoiceAction(action="mute"), req, bot
            )
            assert muted["ok"] is True
            person.edit.assert_awaited_once_with(
                mute=True, reason="CloudTIX Personal Voice Dashboard"
            )
            me = guild.me
            me.guild_permissions.move_members = False
            try:
                await voice.personal_voice_action(
                    GUILD, MEMBER, voice.VoiceAction(action="disconnect"), req, bot
                )
            except HTTPException as exc:
                assert exc.status_code == 403
            else:
                raise AssertionError("Missing Move Members permission was ignored")

        req, bot, _, bot_member, _, _ = setup(is_bot=True)
        try:
            await voice.personal_voice_action(
                GUILD, MEMBER, voice.VoiceAction(action="mute"), req, bot
            )
        except HTTPException as exc:
            assert exc.status_code == 403
        else:
            raise AssertionError("Bot must not be moderated")

    with patch.dict(os.environ, {"PERSONAL_VOICE_GUILD_ID": "",
                                 "PERSONAL_VOICE_OWNER_ID": "",
                                 "OWNER_IDS": str(OWNER)}, clear=False):
        raises(503, lambda: voice._scope(req, bot, GUILD))
    print("personal_voice: offline checks passed")


if __name__ == "__main__":
    asyncio.run(main())
