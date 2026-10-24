"""Regressions reproduced from bounded Railway logs; synthetic data only."""
import asyncio
import importlib
from pathlib import Path
import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "bot"))


@pytest.fixture
def isolated(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("PYTHON_DOTENV_DISABLED", "1")
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    for key in ("AIVEN_DATABASE_URL", "AIVEN_CA_CERT", "RAILWAY_SERVICE_ID", "RAILWAY_ENVIRONMENT_ID"):
        monkeypatch.delenv(key, raising=False)
    (tmp_path / "db").mkdir()
    return tmp_path


@pytest.mark.asyncio
@pytest.mark.parametrize("module_name,class_name", [
    ("blacklist", "Blacklist"), ("Media", "Media"), ("autoresponder", "AutoResponder")])
async def test_guild_listeners_ignore_dms_without_opening_storage(isolated, monkeypatch, module_name, class_name):
    module = importlib.import_module("cogs.commands." + module_name)
    cog = object.__new__(getattr(module, class_name))
    cog.bot = cog.client = SimpleNamespace(user=SimpleNamespace(id=1))
    connect = Mock(side_effect=AssertionError("A DM must not query guild storage"))
    monkeypatch.setattr(module.aiosqlite, "connect", connect)
    message = SimpleNamespace(guild=None, author=SimpleNamespace(id=2, bot=False), content="hello")
    await cog.on_message(message)
    connect.assert_not_called()


@pytest.mark.asyncio
async def test_blacklist_still_moderates_guild_messages(isolated):
    from cogs.commands.blacklist import Blacklist
    cog = object.__new__(Blacklist)
    cog.get_blacklisted_words = AsyncMock(return_value=["blocked"])
    cog.get_bypassed_users = AsyncMock(return_value=[])
    cog.get_bypassed_roles = AsyncMock(return_value=[])
    warning = SimpleNamespace(delete=AsyncMock())
    message = SimpleNamespace(guild=SimpleNamespace(id=10),
        author=SimpleNamespace(id=2, bot=False, roles=[], mention="<@2>", guild_permissions=SimpleNamespace(administrator=False)),
        content="BLOCKED", delete=AsyncMock(), channel=SimpleNamespace(send=AsyncMock(return_value=warning)))
    await cog.on_message(message)
    message.delete.assert_awaited_once()
    warning.delete.assert_awaited_once_with(delay=3)


@pytest.mark.asyncio
@pytest.mark.parametrize("language", ["de", "en"])
@pytest.mark.parametrize("existing", [True, False])
async def test_activity_summary_uses_v2_and_closes_once(isolated, monkeypatch, language, existing):
    import discord
    from cogs.commands.team_operations import TeamOperations
    from utils import team_operations as store
    monkeypatch.setattr(store, "DB_PATH", str(isolated / "db/activity.db"))
    async with store.connection() as db:
        await db.execute("INSERT INTO activity_checks(id,guild_id,channel_id,message_id,creator_id,title,deadline,created_at,language) VALUES(?,?,?,?,?,?,?,?,?)",
            ("release-check", 10, 20, 30 if existing else None, 2, "Fixture check", 1, 1, language))
        await db.executemany("INSERT INTO activity_members VALUES(?,?,?)", [("release-check", 2, 1), ("release-check", 3, None)])
        await db.commit()
    message = SimpleNamespace(id=30, author=SimpleNamespace(id=1), edit=AsyncMock())
    channel = SimpleNamespace(fetch_message=AsyncMock(return_value=message), send=AsyncMock(return_value=message))
    guild = SimpleNamespace(id=10, get_channel_or_thread=lambda _: channel)
    cog = object.__new__(TeamOperations)
    cog.bot = SimpleNamespace(user=SimpleNamespace(id=1), get_guild=lambda _: guild)
    cog._finishing = {}
    check = await store.get_check("release-check")
    await asyncio.wait_for(asyncio.gather(cog.finish(check), cog.finish(check)), timeout=8)
    operation = message.edit if existing else channel.send
    operation.assert_awaited_once()
    packet = operation.await_args.kwargs
    assert "embed" not in packet and not packet.get("embeds")
    assert isinstance(packet["view"], discord.ui.LayoutView)
    components = str(packet["view"].to_components())
    assert "<@2>" in components and "<@3>" in components
    assert "Fixture check" in components
    assert not packet["allowed_mentions"].everyone
    assert (await store.get_check("release-check"))["state"] == "closed"
    if existing:
        channel.send.assert_not_awaited()
