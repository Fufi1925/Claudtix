#!/usr/bin/env python3
"""The removed voice-channel roles end cleanly and leave other voice data alone.

Run:  python3 tests/test_retired_voice_roles.py
"""
import os
import sqlite3
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import discord  # noqa: E402

from utils import guild_modules, retired_voice_roles as retired  # noqa: E402

GUILD, ROLE = 100000000000000001, 200000000000000001


class Role:
    def __init__(self, rid, position): self.id, self.position, self.managed = rid, position, False
    def __lt__(self, other): return self.position < other.position


class Ending(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for module, name in ((retired, "invc.db"), (guild_modules, "settings.db")):
            patcher = patch.object(module, "DB_PATH", f"{folder.name}/{name}")
            patcher.start()
            self.addCleanup(patcher.stop)
        patcher = patch.object(retired, "PAUSE", 0)
        patcher.start()
        self.addCleanup(patcher.stop)
        with sqlite3.connect(retired.DB_PATH) as db:
            db.execute("CREATE TABLE vcroles(guild_id INTEGER PRIMARY KEY, role_id INTEGER NOT NULL, enabled INTEGER DEFAULT 0)")
            db.execute("CREATE TABLE vcrole_roles(guild_id INTEGER, role_id INTEGER)")
            db.execute("CREATE TABLE unrelated(value TEXT)")
            db.execute("INSERT INTO vcroles VALUES(?,?,1)", (GUILD, ROLE))
            db.execute("INSERT INTO vcroles VALUES(?,?,0)", (GUILD + 1, ROLE))
            db.execute("INSERT INTO vcrole_roles VALUES(?,?)", (GUILD, ROLE))
        with sqlite3.connect(guild_modules.DB_PATH) as db:
            db.execute("CREATE TABLE guild_module_states(guild_id INTEGER, module TEXT, enabled INTEGER)")
            db.executemany("INSERT INTO guild_module_states VALUES(?,?,0)", [(GUILD, "invcrole"), (GUILD, "j2c")])
        self.role = Role(ROLE, 1)
        self.guild = types.SimpleNamespace(
            id=GUILD, unavailable=False, get_role=lambda rid: self.role if rid == ROLE else None,
            me=types.SimpleNamespace(guild_permissions=discord.Permissions.all(), top_role=Role(1, 9)), members=[])
        self.bot = types.SimpleNamespace(wait_until_ready=AsyncMock(), user=types.SimpleNamespace(id=1),
                                         get_guild=lambda gid: self.guild if gid == GUILD else None)

    def member(self, talking=True, held=True):
        voice = types.SimpleNamespace(channel=object()) if talking else None
        person = types.SimpleNamespace(bot=False, voice=voice, roles=[self.role] if held else [], remove_roles=AsyncMock())
        self.guild.members.append(person)
        return person

    def tables(self):
        with sqlite3.connect(retired.DB_PATH) as db:
            return {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}

    async def test_only_people_in_voice_give_the_role_back_and_the_data_goes(self):
        talking, away, without = self.member(), self.member(talking=False), self.member(held=False)
        self.assertEqual(await retired.finish(self.bot), {"finished": 1, "waiting": 0})
        talking.remove_roles.assert_awaited_once()
        away.remove_roles.assert_not_awaited()
        without.remove_roles.assert_not_awaited()
        self.assertEqual(self.tables(), {"unrelated"})
        with sqlite3.connect(guild_modules.DB_PATH) as db:
            self.assertEqual(db.execute("SELECT module FROM guild_module_states").fetchall(), [("j2c",)])
        self.assertEqual(await retired.finish(self.bot), {"finished": 0, "waiting": 0}, "a second start does nothing")

    async def test_an_outage_keeps_the_data_for_the_next_start(self):
        response = types.SimpleNamespace(status=503, reason="down")
        self.member().remove_roles.side_effect = discord.HTTPException(response, "down")
        self.assertEqual((await retired.finish(self.bot))["waiting"], 1)
        self.assertIn("vcroles", self.tables())

    async def test_no_file_is_fine(self):
        os.unlink(retired.DB_PATH)
        self.assertEqual(await retired.finish(self.bot), {"finished": 0, "waiting": 0})
        self.assertFalse(os.path.exists(retired.DB_PATH))


if __name__ == "__main__":
    unittest.main()
