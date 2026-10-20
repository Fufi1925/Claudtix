import asyncio
import copy
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import discord
import pytest
from discord.http import Route

from utils import guild_delivery, guild_i18n, guild_locale, verify_store


def test_discord_payloads_localize_visible_copy_and_keep_callback_data_exact(monkeypatch):
    monkeypatch.setattr(guild_locale, "_languages", {123: "de", 456: "en"})
    original = {"content": "Settings saved.", "allowed_mentions": {"parse": []}, "components": [{"type": 17, "components": [
        {"type": 10, "content": "Server verification"},
        {"type": 12, "items": [{"media": {"url": "https://example.com/verify-cloudtix-v2.gif"}}]},
        {"type": 1, "components": [{"type": 2, "label": "Verify", "custom_id": "verify_accept", "style": 1, "emoji": {"id": "123456789012345678", "name": "custom", "animated": True}}]},
        {"type": 1, "components": [{"type": 3, "custom_id": "select_role", "options": [{"label": "Warnings", "value": "warnings"}]}]},
    ]}]}
    snapshot = copy.deepcopy(original)
    route = Route("POST", "/channels/{channel_id}/messages", channel_id=7)
    bot = SimpleNamespace(_connection=SimpleNamespace(get_channel=lambda cid: SimpleNamespace(guild=SimpleNamespace(id=123))))
    result = guild_delivery.transform(route, {"json": original}, bot=bot)["json"]
    assert original == snapshot
    assert result["components"][0]["components"][0]["content"] == "Server-Verifizierung"
    assert result["components"][0]["components"][1]["items"][0]["media"]["url"].endswith("/verify-cloudtix-de-v2.gif")
    button = result["components"][0]["components"][2]["components"][0]
    assert button["label"] == "Verifizieren" and button["custom_id"] == "verify_accept"
    assert button["emoji"] == snapshot["components"][0]["components"][2]["components"][0]["emoji"]
    option = result["components"][0]["components"][3]["components"][0]["options"][0]
    assert option["value"] == "warnings"
    assert result["allowed_mentions"] == original["allowed_mentions"]
    with guild_locale.scope(456):
        restored = guild_delivery.transform(Route("POST", "/webhooks/{webhook_id}/{webhook_token}", webhook_id=1, webhook_token="test-only"), {"payload": result})["payload"]
    assert restored["components"][0]["components"][0]["content"] == "Server verification"
    assert restored["components"][0]["components"][1]["items"][0]["media"]["url"].endswith("/verify-cloudtix-v2.gif")


def test_multipart_and_custom_copy_protection(monkeypatch):
    monkeypatch.setattr(guild_locale, "_languages", {123: "de"})
    route = Route("POST", "/interactions/{interaction_id}/{interaction_token}/callback", interaction_id=1, interaction_token="test-only")
    data = {"type": 4, "data": {"content": "Server verification", "components": [{"type": 1, "components": [{"type": 2, "label": "Verify", "custom_id": "keep_this"}]}]}}
    token = guild_delivery._protected.set(frozenset({"Server verification"}))
    try:
        with guild_locale.scope(123): result = guild_delivery.transform(route, {"multipart": [{"name": "payload_json", "value": json.dumps(data)}, {"name": "files[0]", "value": b"not translated"}]})
    finally: guild_delivery._protected.reset(token)
    rendered = json.loads(result["multipart"][0]["value"])
    assert rendered["data"]["content"] == "Server verification"
    assert rendered["data"]["components"][0]["components"][0]["label"] == "Verifizieren"
    assert result["multipart"][1]["value"] == b"not translated"


def test_parameters_can_move_without_swapping_user_and_duration():
    source = "Ich schicke in 17 Sekunden `>help` — du musst nichts tippen."
    english = guild_i18n.translate(source, "en")
    assert "`>help` in 17 seconds" in english
    assert guild_i18n.translate(english, "de") == source
    assert guild_i18n.translate("Our custom guild text for Alice", "de") == "Our custom guild text for Alice"


def test_server_language_switches_stock_verify_fields_and_keeps_custom_copy(monkeypatch):
    monkeypatch.setattr(guild_locale, "_languages", {123: "en"})
    english = verify_store.normalise({}, 123)
    assert english["button_label"] == "Verify"
    guild_locale._languages[123] = "de"
    german = verify_store.normalise(english, 123)
    assert german["button_label"] == "Verifizieren"
    assert "Server-Verifizierung" in german["panel_title"]
    assert verify_store.panel_banner_url(123).endswith("verify-cloudtix-de-v2.gif")
    german["panel_text"] = "Our own server guide stays exactly as written."
    guild_locale._languages[123] = "en"
    restored = verify_store.normalise(german, 123)
    assert restored["button_label"] == "Verify"
    assert restored["panel_text"] == german["panel_text"]
    assert verify_store.panel_banner_url(123).endswith("verify-cloudtix-v2.gif")


def test_install_covers_persistent_v2_and_modal_callbacks(monkeypatch):
    monkeypatch.setattr(guild_delivery, "_installed", False)
    monkeypatch.setattr(guild_delivery, "_adapter_installed", True)
    monkeypatch.setattr(guild_locale, "_languages", {123: "de"})
    seen = []
    async def scheduled(self, *args): seen.append(guild_locale.language())
    monkeypatch.setattr(discord.ui.View, "_scheduled_task", scheduled)
    monkeypatch.setattr(discord.ui.LayoutView, "_scheduled_task", scheduled)
    monkeypatch.setattr(discord.ui.Modal, "_scheduled_task", scheduled)
    async def scenario():
        bot = SimpleNamespace(_run_event=AsyncMock(), http=SimpleNamespace(request=AsyncMock()))
        guild_delivery.install(bot)
        interaction = SimpleNamespace(guild_id=123, channel_id=7, token="test-only")
        view = discord.ui.LayoutView()
        await view._scheduled_task(None, interaction)
        modal = discord.ui.Modal(title="Test")
        await modal._scheduled_task(interaction, [], {})
        assert seen == ["de", "de"]
        assert guild_locale.current_guild() is None
    asyncio.run(scenario())
