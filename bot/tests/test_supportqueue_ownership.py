"""Refresh ownership without bypassing tenant isolation or hiding outages."""
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, main
from unittest.mock import AsyncMock, Mock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.routes import supportqueue as route
from fastapi import HTTPException

class OwnershipTests(IsolatedAsyncioTestCase):
    async def test_refresh_precedes_filtered_lookup(self):
        state = {'fresh': False}
        guild = object()
        async def refresh(gid, bid):
            self.assertEqual((gid, bid), (7, 8))
            state['fresh'] = True
            return True
        bot = SimpleNamespace(user=SimpleNamespace(id=8), get_guild=lambda _: guild if state['fresh'] else None)
        with patch.object(route.custom_bots, 'owns_async', side_effect=refresh):
            self.assertIs(await route._guild_or_404(bot, 7), guild)

    async def test_other_bot_assignment_is_denied_before_lookup(self):
        bot = SimpleNamespace(user=SimpleNamespace(id=8), get_guild=Mock())
        with patch.object(route.custom_bots, 'owns_async', AsyncMock(return_value=False)):
            with self.assertRaises(HTTPException) as error:
                await route._guild_or_404(bot, 7)
        self.assertEqual(error.exception.status_code, 404)
        bot.get_guild.assert_not_called()

    async def test_reader_outage_is_503_and_never_exposes_guild(self):
        bot = SimpleNamespace(user=SimpleNamespace(id=8), get_guild=Mock())
        for failure in (RuntimeError('unavailable'), TimeoutError()):
            with patch.object(route.custom_bots, 'owns_async', AsyncMock(side_effect=failure)):
                with self.assertRaises(HTTPException) as error:
                    await route._guild_or_404(bot, 7)
            self.assertEqual(error.exception.status_code, 503)
        bot.get_guild.assert_not_called()

if __name__ == '__main__': main()
