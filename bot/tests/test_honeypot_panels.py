import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import discord
import pytest
from cogs.commands.honeypot import Honeypot, KicksButton
from utils import honeypot as store
from utils import interaction_notices


def text_of(view):
    return "\n".join(item.content for item in view.walk_children() if isinstance(item, discord.ui.TextDisplay))


def test_persistent_button_opens_private_real_statistics_with_own_brand(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "DB_PATH", str(tmp_path / "honeypot.db"))
    monkeypatch.setenv("NEXTAUTH_URL", "https://cloudtix.vercel.app")
    async def scenario():
        views = []
        bot = SimpleNamespace(guilds=[1, 2, 3], add_view=views.append, wait_until_ready=AsyncMock(),
                              user=SimpleNamespace(id=1530349205372145715, display_avatar=SimpleNamespace(url="https://cdn.discordapp.com/avatars/123/logo.png")))
        cog = Honeypot(bot)
        bot.get_cog = lambda name: cog
        await cog.cog_load()
        try:
            await store.save(await cog._db(), 111, enabled=True, channel_id=999, kicks=2)
            await store.save(await cog._db(), 222, enabled=True, kicks=3)
            assert views[0].is_persistent()
            button = views[0].children[0]
            assert button.custom_id == "honeypot:kicks" and not button.disabled
            interaction = SimpleNamespace(guild_id=111, client=bot, user=SimpleNamespace(),
                response=SimpleNamespace(defer=AsyncMock()), followup=SimpleNamespace(send=AsyncMock()))
            await button.callback(interaction)
            interaction.response.defer.assert_awaited_once_with(ephemeral=True)
            reply = interaction.followup.send.call_args.kwargs
            assert reply["ephemeral"] and reply["view"].has_components_v2()
            body = text_of(reply["view"])
            assert "What is a Honeypot?" in body and __import__("utils.emoji", fromlist=["ICONS_WARNING"]).ICONS_WARNING in body
            assert "Total moderated in this server: `2`" in body and "Total moderations: `5`" in body
            assert "Total servers: `3`" in body
            links = [item.url for item in reply["view"].walk_children() if isinstance(item, discord.ui.Button)]
            assert "https://cloudtix.vercel.app/docs" in links
            assert "https://cloudtix.vercel.app/honeypot/stats" in links
            assert any("client_id=1530349205372145715" in link for link in links)
            assert all("riskymh" not in link for link in links)
            await store.save(await cog._db(), 111, enabled=False)
            await button.callback(interaction)
            assert "Module disabled" in text_of(interaction.followup.send.call_args.kwargs["view"])
        finally:
            await cog.cog_unload()
    asyncio.run(scenario())


def test_disabled_notice_distinguishes_members_and_administrators():
    async def scenario():
        for permissions, expected in [
            (discord.Permissions.none(), "Ask a server administrator"),
            (discord.Permissions(administrator=True), "Please enable this module"),
            (discord.Permissions(manage_guild=True), "Please enable this module"),
        ]:
            user = SimpleNamespace(guild_permissions=permissions)
            inter = SimpleNamespace(user=user, response=SimpleNamespace(is_done=lambda: False, send_message=AsyncMock()))
            await interaction_notices.notify(inter, "honeypot")
            reply = inter.response.send_message.call_args.kwargs
            assert reply["ephemeral"] and reply["view"].has_components_v2()
            body = text_of(reply["view"])
            assert expected in body and __import__("utils.emoji", fromlist=["ICONS_WARNING"]).ICONS_WARNING in body
            if not permissions.administrator and not permissions.manage_guild:
                assert "disabled intentionally" in body
    asyncio.run(scenario())


def test_existing_panels_are_upgraded_once_after_startup(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "DB_PATH", str(tmp_path / "honeypot.db"))
    async def scenario():
        bot = SimpleNamespace(wait_until_ready=AsyncMock(), add_view=lambda view: None, get_guild=lambda guild_id: SimpleNamespace(id=guild_id))
        cog = Honeypot(bot)
        await cog.cog_load()
        try:
            await store.save(await cog._db(), 111, enabled=True)
            await store.save(await cog._db(), 222, enabled=False)
            cog.publish = AsyncMock()
            await cog.on_ready()
            await cog.on_ready()
            assert cog.publish.await_count == 1
            assert cog.publish.call_args.args[0].id == 111
        finally:
            await cog.cog_unload()
    asyncio.run(scenario())
