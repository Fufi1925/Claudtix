"""The removed night mode must not leave a server locked."""
import asyncio
import sqlite3
from contextlib import closing
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import discord
import pytest

from utils import extras_store, guild_modules, retired_nightmode as retired


class Response:
    status, reason, headers = 403, "no", {}


def channel(cid, closed=True):
    overwrite = discord.PermissionOverwrite(send_messages=False if closed else None, view_channel=True)
    return NS(id=cid, overwrites_for=lambda role: overwrite, set_permissions=AsyncMock())


@pytest.fixture
def files(tmp_path, monkeypatch):
    night, settings = tmp_path / "nightmode.db", tmp_path / "settings.db"
    monkeypatch.setattr(retired, "DB_PATH", str(night))
    monkeypatch.setattr(guild_modules, "DB_PATH", str(settings))
    monkeypatch.setattr(retired, "PAUSE", 0)
    with closing(sqlite3.connect(night)) as db:
        db.execute("CREATE TABLE Nightmode (guildId TEXT, roleId TEXT, adminPermissions INTEGER)")
        db.execute("CREATE TABLE nightmode_schedule (guild_id INTEGER PRIMARY KEY, enabled INTEGER, start_hour INTEGER, end_hour INTEGER, timezone TEXT, channels TEXT, active INTEGER)")
        db.execute("INSERT INTO nightmode_schedule VALUES (1, 1, 23, 7, 'UTC', '[10, 11, 12]', 1), (2, 1, 23, 7, 'UTC', '[20]', 0), (3, 0, 23, 7, 'UTC', '[30]', 1)")
        db.execute("INSERT INTO Nightmode VALUES ('1', '50', 8), ('1', '51', 8)")
        db.commit()
    with closing(sqlite3.connect(settings)) as db:
        db.execute("CREATE TABLE guild_module_states (guild_id INTEGER, module TEXT, enabled INTEGER)")
        db.execute("INSERT INTO guild_module_states VALUES (1, 'nightmode', 0), (1, 'welcome', 0)")
        db.commit()

    def rows(path, query):
        with closing(sqlite3.connect(path)) as db:
            return db.execute(query).fetchall()
    return NS(night=lambda table: rows(night, f"SELECT * FROM {table}"), modules=lambda: rows(settings, "SELECT module FROM guild_module_states"))


def bot_with(guilds):
    return NS(wait_until_ready=AsyncMock(), get_guild=lambda gid: guilds.get(gid))


def test_closed_channels_open_and_roles_keep_every_other_permission(files):
    closed, opened = channel(10), channel(11, closed=False)
    role = NS(id=50, permissions=discord.Permissions(manage_messages=True), edit=AsyncMock())
    admin = NS(id=51, permissions=discord.Permissions(administrator=True), edit=AsyncMock())
    guild = NS(id=1, unavailable=False, default_role=NS(id=1), get_channel={10: closed, 11: opened}.get, get_role={50: role, 51: admin}.get)
    bot = bot_with({1: guild})
    assert asyncio.run(retired.finish(bot)) == {"opened": 1, "restored": 1, "waiting": 1}
    overwrite = closed.set_permissions.await_args.kwargs["overwrite"]
    assert overwrite.send_messages is None and overwrite.view_channel is True
    opened.set_permissions.assert_not_awaited()
    permissions = role.edit.await_args.kwargs["permissions"]
    assert permissions.administrator and permissions.manage_messages
    admin.edit.assert_not_awaited()
    # Server 3 is not reachable and is tried again later, server 2 was open.
    assert [row[0] for row in files.night("nightmode_schedule")] == [3] and files.night("Nightmode") == []
    assert files.modules() == [("welcome",)]
    closed.set_permissions.reset_mock()
    asyncio.run(retired.finish(bot))
    closed.set_permissions.assert_not_awaited()


def test_a_refusal_keeps_the_entry_for_the_next_start(files):
    closed = channel(10)
    closed.set_permissions.side_effect = discord.Forbidden(Response(), "no")
    guild = NS(id=1, unavailable=False, default_role=NS(id=1), get_channel={10: closed}.get, get_role=lambda _: None)
    asyncio.run(retired.finish(bot_with({1: guild})))
    assert 1 in [row[0] for row in files.night("nightmode_schedule")]


def test_nothing_happens_without_old_data_and_the_module_is_gone(tmp_path, monkeypatch):
    monkeypatch.setattr(retired, "DB_PATH", str(tmp_path / "none.db"))
    monkeypatch.setattr(guild_modules, "DB_PATH", str(tmp_path / "none-settings.db"))
    bot = bot_with({})
    assert asyncio.run(retired.finish(bot)) == {"opened": 0, "restored": 0, "waiting": 0}
    bot.wait_until_ready.assert_not_awaited()
    assert not list(tmp_path.iterdir())
    assert "nightmode" not in guild_modules.MODULE_KEYS and not hasattr(extras_store, "NIGHTMODE_DB")
