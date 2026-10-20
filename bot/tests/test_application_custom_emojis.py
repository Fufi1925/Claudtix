"""Category storage and Discord options keep exact custom emoji IDs/animation."""
import asyncio

import pytest

from cogs.commands.applications import ApplicationPanelView
from utils import application_store as store


def test_custom_emoji_category_roundtrip_and_discord_payload(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "APP_DB", str(tmp_path / "applications.db"))

    async def scenario():
        panel = await store.create_panel(123, "Team")
        for icon, emoji_id, animated in (
            ("<:my_team:123456789012345678>", "123456789012345678", False),
            ("<a:my_team:123456789012345679>", "123456789012345679", True),
        ):
            created = await store.upsert_category(123, panel["panel_id"], {
                "name": "Moderator", "emoji": icon,
                "questions": ["Warum?", "Wann?", "Wie?"],
            })
            category = await store.get_category(created["category_id"])
            assert category["emoji"] == icon
            view = ApplicationPanelView(None, {"categories": [category]})
            option = view.auswahl.to_component_dict()["options"][0]
            assert option["label"] == "Moderator"
            assert str(option["emoji"]["id"]) == emoji_id
            assert bool(option["emoji"].get("animated")) is animated
            assert option["value"] == str(category["category_id"])
            view.stop()

    asyncio.run(scenario())


def test_legacy_category_emoji_codes_are_separate_from_option_labels():
    async def scenario():
        for category in (
            {"category_id": 1, "name": "<a:team:123456789012345678> Team", "emoji": ""},
            {"category_id": 1, "name": "Team", "emoji": "<emoji:123456789012345678>"},
        ):
            view = ApplicationPanelView(None, {"categories": [category]})
            option = view.auswahl.to_component_dict()["options"][0]
            assert option["label"] == "Team"
            assert str(option["emoji"]["id"]) == "123456789012345678"
            view.stop()

    asyncio.run(scenario())
