"""Banner der Moderations-DMs: Website zuerst, lokale Datei bei Ausfall."""
import asyncio
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bot"))
from utils import dm_delivery, moderation_notices as notices  # noqa: E402

GUILD = SimpleNamespace(id=1, name="Test")
USER = SimpleNamespace(id=2, bot=False)


def media(view):
    return [row["items"][0]["media"]["url"] for row in view.to_components()[0]["components"] if row["type"] == 12]


class ModerationBanners(unittest.TestCase):
    def setUp(self):
        notices._banner_checks.clear()

    def notify(self, reachable):
        with patch.object(notices, "_reachable", reachable), \
                patch.object(dm_delivery, "send_urgent", AsyncMock(return_value="ok")) as send:
            self.assertEqual(asyncio.run(notices.notify(None, USER, GUILD, "ban")), "ok")
        return send.call_args.kwargs

    def test_every_banner_exists_on_website_and_as_fallback(self):
        for action in notices.COPY:
            for language in ("de", "en"):
                self.assertTrue((ROOT / f"dashboard/public/moderation/{action}-{language}-v2.gif").is_file())
                self.assertTrue((notices.ART / f"{action}-{language}-v1.gif").is_file())

    def test_website_banner_needs_no_upload(self):
        sent = self.notify(AsyncMock(return_value=True))
        self.assertNotIn("file", sent)
        self.assertRegex(media(sent["view"])[0], r"^https://.+/moderation/ban-(de|en)-v2\.gif$")

    def test_outage_uses_local_file(self):
        for reachable in (AsyncMock(return_value=False), AsyncMock(side_effect=asyncio.TimeoutError)):
            notices._banner_checks.clear()
            sent = self.notify(reachable)
            self.assertEqual(sent["file"].filename, "moderation.gif")
            self.assertEqual(media(sent["view"]), [notices.ATTACHMENT])

    def test_result_is_cached(self):
        reachable = AsyncMock(return_value=True)
        self.notify(reachable)
        self.notify(reachable)
        reachable.assert_awaited_once()

    def test_revise_keeps_the_sent_banner(self):
        for attachments, expected in (([object()], notices.ATTACHMENT), ([], "https://")):
            message = SimpleNamespace(attachments=attachments, edit=AsyncMock())
            with patch.object(notices, "_reachable", AsyncMock(return_value=True)):
                asyncio.run(notices.revise(message, GUILD, USER, "ban"))
            self.assertTrue(media(message.edit.call_args.kwargs["view"])[0].startswith(expected))


if __name__ == "__main__":
    unittest.main()
