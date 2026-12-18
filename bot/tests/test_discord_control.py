"""Discord Check state and Discord Components V2, without live Discord calls."""
import asyncio
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, patch

import discord
import pytest

from cogs.commands.discord_control import DiscordControl, ProfilePreview, review_view, source_hash, sticky_view
from utils import discord_control_store as store, guild_locale, rp_store

GID = 111111111111111111
CHANNEL = 222222222222222222
SOURCE = 333333333333333333
MEMBER = 444444444444444444
ROLE = 555555555555555555
PANEL = 666666666666666666


@pytest.fixture
def isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(rp_store, "DB_PATH", str(tmp_path / "rp.db"))
    monkeypatch.setattr(guild_locale, "language", lambda _gid: "en")


def submission():
    guild = NS(id=GID, get_role=lambda rid: NS(id=rid))
    channel = NS(id=CHANNEL, guild=guild, fetch_message=AsyncMock())
    source = NS(id=SOURCE, guild=guild, channel=channel, author=NS(id=MEMBER, mention=f"<@{MEMBER}>"),
                content="CloudTIX_Test", attachments=[], created_at=discord.utils.utcnow(), reply=AsyncMock(),
                add_reaction=AsyncMock())
    channel.fetch_message.return_value = source
    source.reply.return_value = NS(id=PANEL, delete=AsyncMock())
    return source


def config():
    return store.DEFAULTS | {"enabled": True, "channel_id": str(CHANNEL), "team_role_ids": [str(ROLE)]}


def test_components_include_the_real_profile_link_and_avatar(isolated):
    source = submission()
    profile = {"id": "456", "name": "CloudTIX_Test", "avatar": "https://example.rbxcdn.com/avatar.png"}
    for view in (ProfilePreview(None, source, profile, source_hash(source)), review_view(source, profile, config())):
        wire = str(view.to_components())
        assert "https://www.roblox.com/users/456/profile" in wire
        assert profile["avatar"] in wire
    assert "discord-control:open:" in str(sticky_view(GID, config()).to_components())


@pytest.mark.asyncio
async def test_confirm_posts_once_and_blocks_edited_source(isolated):
    source = submission()
    profile = {"id": "456", "name": "CloudTIX_Test"}
    feature = DiscordControl(NS())
    feature.active = AsyncMock(return_value=config())
    results = await asyncio.gather(*(feature.submit(source, profile, source_hash(source)) for _ in range(2)))
    assert results == [True, False]
    source.reply.assert_awaited_once()
    mentions = source.reply.await_args.kwargs["allowed_mentions"].to_dict()
    assert mentions["users"] == [MEMBER] and mentions["roles"] == [ROLE]
    assert "everyone" not in mentions["parse"] and not mentions.get("replied_user")
    assert await store.review(GID, SOURCE)

    original_hash = source_hash(source)
    source.id += 1
    source.content = "Different_Name"
    assert not await feature.submit(source, profile, original_hash)
    source.reply.assert_awaited_once()


@pytest.mark.asyncio
async def test_review_checks_team_role_and_leaves_original_message(isolated):
    source = submission()
    await store.record(GID, SOURCE, CHANNEL, PANEL, source_hash(source))
    feature = DiscordControl(NS())
    feature.active = AsyncMock(return_value=config())
    panel = NS(id=PANEL, delete=AsyncMock())
    member = NS(id=123, roles=[])
    interaction = NS(guild=source.guild, channel=source.channel, message=panel, user=member,
                     response=NS(defer=AsyncMock(), is_done=lambda: True), followup=NS(send=AsyncMock()))
    # Keep Discord's permission role check, substituting only the transport objects.
    with patch.object(discord, "TextChannel", type(source.channel)), patch.object(discord, "Member", type(member)):
        await feature.decide(interaction, "accept", SOURCE)
        panel.delete.assert_not_awaited()
        source.add_reaction.assert_not_awaited()
        member.roles = [NS(id=ROLE)]
        member.id = MEMBER
        await feature.decide(interaction, "accept", SOURCE)
        source.add_reaction.assert_not_awaited()
        member.id = 123
        source.guild.get_emoji = lambda _: None
        await feature.decide(interaction, "accept", SOURCE)
        await feature.decide(interaction, "accept", SOURCE)
    panel.delete.assert_awaited_once()
    source.add_reaction.assert_awaited_once_with("✅")
    assert (await store.review(GID, SOURCE))["closed"] == 1


@pytest.mark.asyncio
async def test_sticky_keeps_a_single_copy_and_tracks_manual_deletion(isolated):
    feature = DiscordControl(NS())
    first, second = NS(id=PANEL, delete=AsyncMock()), NS(id=PANEL + 1, delete=AsyncMock())
    channel = NS(id=CHANNEL, send=AsyncMock(side_effect=[first, second]), get_partial_message=lambda _id: first)
    guild = NS(id=GID, get_channel=lambda _id: channel)
    assert await feature.configure(guild, config())
    assert await feature.configure(guild, config())
    first.delete.assert_awaited_once()
    _, saved_channel, saved_sticky = await store.settings(GID)
    assert (saved_channel, saved_sticky) == (str(CHANNEL), str(second.id))
    await feature.on_raw_message_delete(NS(guild_id=GID, channel_id=CHANNEL, message_id=first.id))
    assert not feature.dirty
    await feature.on_raw_message_delete(NS(guild_id=GID, channel_id=CHANNEL, message_id=second.id))
    assert feature.dirty == {GID}
