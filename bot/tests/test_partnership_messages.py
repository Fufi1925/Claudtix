"""Real Discord V2 serialization and private prefix dispatch; no live sends."""

import asyncio
import hashlib
import json
import os
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import AsyncMock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
for name, directory in (
    ("utils", "utils"),
    ("cogs", "cogs"),
    ("cogs.commands", "cogs/commands"),
):
    if name not in sys.modules:
        package = types.ModuleType(name)
        package.__path__ = [str(BOT / directory)]
        sys.modules[name] = package

import discord
from discord.ext import commands
from PIL import Image, ImageChops
from utils import application_emojis as emojis, guild_locale
from utils.partnership_messages import ASSETS, USER_IDS, build_card, links
from cogs.commands.partnership import Partnership


USER_ID = 1303627964734246944
SECOND_USER_ID = 1033826242270609449


def walk(value):
    for component in value:
        yield component
        yield from walk(component.get("components", []))


class PartnershipTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(
            patch.dict(
                os.environ,
                {
                    "DASHBOARD_URL": "https://example.test",
                    "SUPPORT_INVITE_URL": "https://discord.gg/example",
                    "PARTNERSHIP_APPLY_URL": "",
                },
            )
        )
        self.enterContext(patch.object(emojis, "_cache", return_value={}))

    async def test_both_templates_serialize_as_banner_first_v2_without_accent(self):
        for language in ("de", "en"):
            for kind in ("benefits", "introduction"):
                with self.subTest(language=language, kind=kind):
                    view, path, name = build_card(kind, language)
                    self.assertTrue(path.exists())
                    self.assertTrue(name.endswith(".gif"))
                    payload = view.to_components()
                    self.assertEqual(len(payload), 1)
                    self.assertEqual(payload[0]["type"], 17)
                    self.assertIsNone(payload[0].get("accent_color"))
                    gallery = payload[0]["components"][0]
                    self.assertEqual(gallery["type"], 12)
                    self.assertEqual(
                        gallery["items"][0]["media"]["url"], "attachment://" + name
                    )
                    components = list(walk(payload))
                    self.assertLessEqual(len(components), 40)
                    text = "\n".join(row.get("content", "") for row in components)
                    self.assertLessEqual(len(text), 4000)
                    self.assertNotIn("AlphaCloud", text)
                    self.assertIn("> ", text)
                    buttons = [row for row in components if row["type"] == 2]
                    self.assertEqual(len(buttons), 2 if kind == "benefits" else 4)
                    for button in buttons:
                        self.assertEqual(button["style"], 5)
                        self.assertTrue(button["url"].startswith("https://"))
                        self.assertIn("emoji", button)
                    self.assertTrue(view._university_dm_custom_copy)
                    view.stop()

    async def test_custom_ids_are_current_and_separate_from_button_labels(self):
        records = {
            entry["key"]: {
                "id": "123456789012345678",
                "name": entry["name"],
                "animated": False,
                "sha256": entry["sha256"],
            }
            for entry in emojis.MANIFEST["emojis"]
            if entry["key"].startswith("partner_")
        }
        with patch.object(emojis, "_cache", return_value=records):
            view, _, _ = build_card("benefits", "de")
        payload = list(walk(view.to_components()))
        self.assertIn("<:ct_partner_", json.dumps(payload))
        for button in [row for row in payload if row["type"] == 2]:
            self.assertEqual(str(button["emoji"]["id"]), "123456789012345678")
            self.assertNotIn("<:", button["label"])
        view.stop()

    async def test_authored_german_and_english_copy_and_banner_selection(self):
        for kind in ("benefits", "introduction"):
            german, german_path, _ = build_card(kind, "de")
            english, english_path, _ = build_card(kind, "en")
            de = json.dumps(german.to_components(), ensure_ascii=False)
            en = json.dumps(english.to_components(), ensure_ascii=False)
            self.assertIn(
                "Voraussetzungen" if kind == "benefits" else "Willkommen bei CloudTIX",
                de,
            )
            self.assertIn(
                "Requirements" if kind == "benefits" else "Welcome to CloudTIX", en
            )
            self.assertNotIn("Voraussetzungen", en)
            self.assertNotIn("Willkommen", en)
            self.assertNotIn("Requirements", de)
            self.assertEqual(
                german_path.name,
                "benefits-de.gif" if kind == "benefits" else "introduction.gif",
            )
            self.assertEqual(
                english_path.name,
                "benefits-en.gif" if kind == "benefits" else "introduction.gif",
            )
            german.stop()
            english.stop()

    async def test_authorized_post_sends_one_local_animation_without_mentions(self):
        captured = []

        async def send(**kwargs):
            self.assertEqual(kwargs["file"].fp.read(6), b"GIF89a")
            self.assertEqual(kwargs["allowed_mentions"].to_dict(), {"parse": []})
            captured.append(kwargs)

        ctx = types.SimpleNamespace(
            author=types.SimpleNamespace(id=USER_ID, bot=False),
            guild=types.SimpleNamespace(id=123),
            send=send,
        )
        with patch.dict(guild_locale._languages, {123: "de"}):
            for user_id in (USER_ID, SECOND_USER_ID):
                ctx.author.id = user_id
                await Partnership(None).post(ctx, "benefits")
        self.assertEqual(USER_IDS, {USER_ID, SECOND_USER_ID})
        self.assertEqual(len(captured), 2)
        self.assertEqual(
            captured[0]["file"].filename, "cloudtix-partner-benefits-de.gif"
        )
        self.assertNotIn("content", captured[0])
        self.assertNotIn("embed", captured[0])

    async def test_owner_or_admin_does_not_bypass_the_exact_id(self):
        for uid, bot in ((USER_ID + 1, False), (USER_ID, True), (SECOND_USER_ID, True)):
            ctx = types.SimpleNamespace(
                author=types.SimpleNamespace(
                    id=uid,
                    bot=bot,
                    guild_permissions=types.SimpleNamespace(administrator=True),
                ),
                guild=object(),
                send=AsyncMock(),
            )
            with self.assertRaises(commands.CheckFailure):
                await Partnership(None).post(ctx, "benefits")
            ctx.send.assert_not_called()

    async def test_private_messages_are_refused(self):
        ctx = types.SimpleNamespace(
            author=types.SimpleNamespace(id=USER_ID, bot=False),
            guild=None,
            send=AsyncMock(),
        )
        with self.assertRaises(commands.NoPrivateMessage):
            await Partnership(None).post(ctx, "introduction")
        ctx.send.assert_not_called()

    async def test_real_prefix_dispatch_accepts_configured_prefix_and_hides_commands(
        self,
    ):
        bot = commands.Bot(command_prefix="?", intents=discord.Intents.none())
        bot._connection.user = types.SimpleNamespace(id=999)
        await bot.add_cog(Partnership(bot))
        for command, kind in (
            ("partnerschaft-main", "benefits"),
            ("partnerschaft", "introduction"),
        ):
            message = types.SimpleNamespace(
                content="?" + command,
                author=types.SimpleNamespace(id=USER_ID, bot=False),
                guild=types.SimpleNamespace(id=123),
                _state=bot._connection,
            )
            ctx = await bot.get_context(message)
            self.assertEqual(ctx.command.name, command)
            self.assertTrue(ctx.command.hidden)
            for user_id in (USER_ID, SECOND_USER_ID):
                message.author.id = user_id
                self.assertTrue(await ctx.command.can_run(ctx))
                with patch.object(
                    bot.get_cog("Partnership"), "post", new_callable=AsyncMock
                ) as post:
                    await ctx.command.callback(bot.get_cog("Partnership"), ctx)
                    post.assert_awaited_once_with(ctx, kind)
            message.author.id = USER_ID + 1
            self.assertFalse(await ctx.command.can_run(ctx))
            message.content = ">" + command
            self.assertIsNone((await bot.get_context(message)).command)
        await bot.close()

    def test_pack_is_complete_original_and_does_not_override_existing_icons(self):
        entries = [
            entry
            for entry in emojis.MANIFEST["emojis"]
            if entry["key"].startswith("partner_")
        ]
        self.assertEqual(len(entries), 20)
        catalog = {entry["key"] for entry in emojis.catalog()["emojis"]}
        for entry in entries:
            path = emojis.ASSETS / entry["file"]
            self.assertEqual(
                hashlib.sha256(path.read_bytes()).hexdigest(), entry["sha256"]
            )
            self.assertEqual(
                path.read_bytes(),
                (
                    BOT.parent / "dashboard/public/emojis/cloudtix" / entry["file"]
                ).read_bytes(),
            )
            self.assertIn(entry["key"], catalog)
            self.assertTrue(entry["manual_only"])
            self.assertEqual(entry["constants"], [])
            self.assertEqual(entry["replaces_keys"], [])
            with Image.open(path) as im:
                self.assertEqual(im.size, (128, 128))
                self.assertEqual(im.mode, "RGBA")
        self.assertEqual(len({entry["name"] for entry in entries}), 20)

    def test_animation_uses_brand_monochrome_and_keeps_moving(self):
        for name in ("benefits-de.gif", "benefits-en.gif", "introduction.gif"):
            with Image.open(ASSETS / name) as image:
                self.assertEqual(image.size, (1000, 400))
                self.assertGreater(image.n_frames, 50)
                self.assertEqual(image.info["loop"], 0)
                self.assertLess((ASSETS / name).stat().st_size, 10 * 1024 * 1024)
                first = image.convert("RGB")
                image.seek(image.n_frames // 2)
                other = image.convert("RGB")
                self.assertIsNotNone(ImageChops.difference(first, other).getbbox())
                red, green, blue = first.split()
                self.assertLessEqual(
                    ImageChops.difference(red, green).getextrema()[1], 8
                )
                self.assertLessEqual(
                    ImageChops.difference(green, blue).getextrema()[1], 8
                )

    def test_links_use_our_brand_and_optional_application_destination(self):
        data = links()
        self.assertEqual(data["apply"], "https://discord.gg/example")
        self.assertIn("1530349205372145715", data["invite"])
        with patch.dict(
            os.environ,
            {"PARTNERSHIP_APPLY_URL": "https://discord.com/channels/123/456"},
        ):
            self.assertEqual(links()["apply"], "https://discord.com/channels/123/456")
        with patch.dict(
            os.environ, {"PARTNERSHIP_APPLY_URL": "https://user:password@example.test"}
        ):
            self.assertEqual(links()["apply"], data["apply"])


if __name__ == "__main__":
    unittest.main()
