#!/usr/bin/env python3
"""The real API routes of auto roles and role panels, with the real server around them.

Run:  python3 tests/test_role_modules_api.py
"""
import os
import sys
import unittest
from unittest.mock import AsyncMock, patch

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.dirname(HERE), HERE]
os.environ["ALLOW_KEYLESS_API"] = "true"
os.environ.pop("DASHBOARD_API_KEY", None)

import test_autorole as auto  # noqa: E402
import test_reaction_panels as panels  # noqa: E402


def client(bot):
    import api.dependencies as dep
    from api.server import create_app
    from security_api_client import TestClient
    dep.set_bot(bot)
    return TestClient(create_app())


class AutoRoles(auto.Base):
    async def test_read_save_and_refuse(self):
        url, http = f"/api/v1/guilds/{auto.GID}/autorole", client(self.bot)
        with patch("utils.feature_audit.log_action", AsyncMock()) as audit:
            self.assertFalse(http.get(url).json()["configured"])
            saved = http.patch(url, json={"actor": "1", "humans": [str(auto.MEMBER)], "delay": 30, "unknown": 1})
            self.assertEqual((saved.status_code, saved.json()["config"]["humans"], saved.json()["config"]["settings"]["delay"]), (200, [str(auto.MEMBER)], 30))
            audit.assert_awaited_once()
            many = http.patch(url, json={"actor": "1", "humans": [str(rid) for rid in (auto.MEMBER, auto.NEWS, auto.BOTS, auto.EXTRA)]})
            self.assertEqual(many.status_code, 400)
            self.assertEqual(http.get(url).json()["humans"], [str(auto.MEMBER)])
            # An older dashboard only knows these two fields.
            self.assertEqual(http.patch(url, json={"humans": [], "bots": [str(auto.BOTS)]}).status_code, 200)
            self.assertEqual(http.get(url).json()["settings"]["delay"], 30)
        self.assertEqual(http.get("/api/v1/guilds/5/autorole").status_code, 404)


class RolePanels(panels.Base):
    async def test_the_life_of_a_panel(self):
        url, http = f"/api/v1/perks/{panels.GID}/reactionroles", client(self.bot)
        with patch("utils.feature_audit.log_action", AsyncMock()):
            row = {"role_id": str(panels.A), "emoji": "🎮"}
            made = http.post(url, json={"actor": "1", "kind": "button", "channel_id": str(panels.CHANNEL), "roles": [row]})
            self.assertEqual(made.status_code, 200, made.text)
            pid = made.json()["panel_id"]
            changed = http.patch(f"{url}/{pid}", json={"actor": "1", "card": {"title": "Spiele"}, "mode": "single"})
            self.assertEqual((changed.json()["config"]["panels"][0]["card"]["title"], changed.json()["config"]["panels"][0]["mode"]), ("Spiele", "single"))
            self.assertEqual(http.post(f"{url}/verify", json={}).json()["checked"], 1)
            self.assertEqual(http.post(f"{url}/{pid}/resend", json={}).status_code, 200)
            self.assertEqual(len(self.channel.messages), 1)
            self.assertFalse(http.patch(url, json={"dm_enabled": False}).json()["config"]["dm_enabled"])
            self.channel.messages[42] = panels.Message(self.channel, 42)
            link = f"https://discord.com/channels/{panels.GID}/{panels.CHANNEL}/42"
            self.assertEqual(http.post(url, json={"actor": "1", "kind": "reaction", "own": False, "message_link": link, "roles": [row]}).status_code, 200)
            self.assertEqual(http.post(url, json={"actor": "1", "kind": "reaction", "own": False, "message_link": "x", "roles": [row]}).status_code, 400)
            self.assertEqual(http.delete(f"{url}/{pid}").status_code, 200)
            self.assertEqual(http.delete(f"{url}/{pid}").status_code, 404)
            self.assertEqual(len(http.get(url).json()["panels"]), 1)
        self.assertEqual(http.get(f"{url}/messages?channel_id={panels.CHANNEL}").status_code, 403)


if __name__ == "__main__":
    unittest.main()
