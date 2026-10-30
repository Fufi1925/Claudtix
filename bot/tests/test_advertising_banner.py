"""Shared artwork and upgrade of stored messages without sending replacements."""
import asyncio
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
if "utils" not in sys.modules:
    package = types.ModuleType("utils")
    package.__path__ = [str(BOT / "utils")]
    sys.modules["utils"] = package
    for name in ("teamlist_store", "team_update_store"):
        sys.modules["utils." + name] = types.ModuleType("utils." + name)

import aiosqlite
from PIL import Image
from utils import advertising_banner as banner, support_cases as db, support_case_service as service
from utils import support_case_views, absence_views, team_update_cards

NS = types.SimpleNamespace


class FakeChannel:
    def __init__(self):
        self.id = 300
        self.message = NS(edit=AsyncMock())
        self.send = AsyncMock()

    def get_partial_message(self, _):
        return self.message


class AdvertisingBannerTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.enterContext(patch.object(db, "DB_PATH", str(Path(self.tmp.name) / "support.db")))
        self.enterContext(patch.object(service.discord, "TextChannel", FakeChannel))
        self.enabled = self.enterContext(patch.object(service.support_queue, "banner_enabled", return_value=True))
        self.channel, self.dm = FakeChannel(), FakeChannel()
        self.recipient = NS(send=AsyncMock())
        self.bot = NS(get_partial_messageable=lambda _: self.dm, get_user=lambda _: self.recipient,
                      fetch_user=AsyncMock())
        self.config = dict(guild_id=100, room_name="Support", notes_enabled=False,
                           notify_channel_id=300, ping_role_id=None)
        self.service = service.SupportCases(NS(client=self.bot, settings=AsyncMock(return_value=self.config)))
        self.guild = NS(id=100, get_channel=lambda _: self.channel)
        await db.setup()

    async def legacy_case(self):
        row = await db.create(100, 200, 300, "en")
        row = await db.update(row["id"], message_id=400, send_attempted=1, status="closed",
                              supporter_id=201, started_at=100, ended_at=200, dm_attempted=1,
                              dm_channel_id=500, dm_message_id=600)
        await db.rendered(row)
        return await db.get(row["id"])

    async def reconcile(self):
        await self.service.reconcile(self.guild, self.config, set(), True, True)

    def close_files(self):
        for ch in (self.channel, self.dm):
            for call in ch.message.edit.await_args_list:
                for file in call.kwargs.get("attachments", []):
                    file.close()

    async def test_old_channel_and_feedback_messages_upgrade_once_without_resending_or_ping(self):
        row = await self.legacy_case()
        try:
            await self.reconcile()
            for ch in (self.channel, self.dm):
                ch.message.edit.assert_awaited_once()
                ch.send.assert_not_awaited()
                args = ch.message.edit.await_args.kwargs
                self.assertEqual(args["attachments"][0].filename, banner.FILENAME)
                self.assertEqual(args["allowed_mentions"].to_dict(), {"parse": []})
            self.recipient.send.assert_not_awaited()
            updated = await db.get(row["id"])
            self.assertEqual(updated["message_id"], 400)
            self.assertEqual(updated["dm_message_id"], 600)
            self.assertEqual(updated["banner_revision"], banner.REVISION)
            self.assertEqual(updated["dm_banner_revision"], banner.REVISION)
            await self.reconcile()
            self.channel.message.edit.assert_awaited_once()
            self.dm.message.edit.assert_awaited_once()
        finally:
            self.close_files()

    async def test_hidden_premium_banner_stays_hidden_during_upgrade(self):
        self.enabled.return_value = False
        row = await self.legacy_case()
        await self.reconcile()
        for ch in (self.channel, self.dm):
            args = ch.message.edit.await_args.kwargs
            self.assertEqual(args["attachments"], [])
            self.assertNotIn(banner.ATTACHMENT_URL, str(args["view"].to_components()))
        updated = await db.get(row["id"])
        self.assertEqual((updated["banner_visible"], updated["dm_banner_visible"]), (0, 0))
        self.assertEqual(updated["banner_revision"], banner.REVISION)

    async def test_failed_edit_keeps_revision_pending_for_retry(self):
        import discord
        row = await self.legacy_case()
        self.channel.message.edit.side_effect = discord.Forbidden(NS(status=403, reason="Forbidden"), "test")
        try:
            await self.reconcile()
            updated = await db.get(row["id"])
            self.assertEqual(updated["banner_revision"], "")
            self.assertIn(row["id"], self.service.retry)
            self.channel.send.assert_not_awaited()
        finally:
            self.close_files()

    async def test_historical_updates_are_bounded_and_resume_on_next_cycle(self):
        rows = [await self.legacy_case() for _ in range(4)]
        try:
            await self.reconcile()
            self.assertEqual(self.channel.message.edit.await_count, 3)
            self.assertEqual(self.dm.message.edit.await_count, 3)
            await self.reconcile()
            self.assertEqual(self.channel.message.edit.await_count, 4)
            self.assertEqual(self.dm.message.edit.await_count, 4)
            for row in rows:
                self.assertEqual((await db.get(row["id"]))["banner_revision"], banner.REVISION)
            self.recipient.send.assert_not_awaited()
        finally:
            self.close_files()

    async def test_missing_originals_are_not_recreated_or_retried_forever(self):
        import discord
        row = await self.legacy_case()
        for ch in (self.channel, self.dm):
            ch.message.edit.side_effect = discord.NotFound(NS(status=404, reason="Not Found"), "test")
        try:
            await self.reconcile()
            await self.reconcile()
            for ch in (self.channel, self.dm):
                ch.message.edit.assert_awaited_once()
                ch.send.assert_not_awaited()
            updated = await db.get(row["id"])
            self.assertEqual(updated["banner_revision"], banner.REVISION)
            self.assertEqual(updated["dm_banner_revision"], banner.REVISION)
        finally:
            self.close_files()

    async def test_legacy_schema_adds_revision_columns_without_losing_data(self):
        row = await self.legacy_case()
        async with aiosqlite.connect(db.DB_PATH) as conn:
            await conn.execute("ALTER TABLE support_cases DROP COLUMN banner_revision")
            await conn.execute("ALTER TABLE support_cases DROP COLUMN dm_banner_revision")
            await conn.commit()
        await db.setup()
        await db.setup()
        updated = await db.get(row["id"])
        self.assertEqual(updated["message_id"], 400)
        self.assertEqual(updated["banner_revision"], "")
        self.assertEqual(updated["dm_banner_revision"], "")

    def test_all_consumers_and_dashboard_revision_use_identical_transparent_animation(self):
        from hashlib import sha256
        # Exact GIF supplied again by the user on 30 October; preserve all bytes.
        self.assertEqual(sha256(banner.FOOTER.read_bytes()).hexdigest(),
                         "3bf8bd889c75a334143ad39379759ba1b5daa06ccfbaf5144dedc432285141bd")
        for module in (support_case_views, absence_views, team_update_cards):
            self.assertEqual(module.FOOTER, banner.FOOTER)
            self.assertEqual(module.ATTACHMENT_URL, banner.ATTACHMENT_URL)
        public = BOT.parent / "dashboard/public" / banner.FILENAME
        self.assertEqual(public.read_bytes(), banner.FOOTER.read_bytes())
        metadata = json.loads((BOT.parent / "dashboard/lib/advertising-banner.json").read_text())
        self.assertEqual(metadata, dict(filename=banner.FILENAME, revision=banner.REVISION))
        with Image.open(banner.FOOTER) as gif:
            self.assertEqual(gif.n_frames, 20)
            self.assertEqual(gif.info["loop"], 0)
            frames = set()
            for n in range(gif.n_frames):
                gif.seek(n)
                frame = gif.convert("RGBA")
                self.assertEqual(frame.getpixel((0, 0))[3], 0)
                self.assertEqual(frame.getpixel((999, 63))[3], 0)
                self.assertEqual(frame.getpixel((15, 32))[3], 255)
                self.assertEqual(gif.info["duration"], 100)
                frames.add(frame.tobytes())
            self.assertEqual(len(frames), 20)


if __name__ == "__main__":
    unittest.main()
