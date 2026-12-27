import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import discord
import aiosqlite

from utils import emoji, verify_store
from cogs.commands.verification import ConfigurablePanel, VCard, Verification


def text_of(view):
    return "\n".join(item.content for item in view.walk_children() if isinstance(item, discord.ui.TextDisplay))


def test_english_defaults_migrate_stock_fields_without_overwriting_custom_text():
    settings = verify_store.normalise({
        "panel_title": f"{emoji.WARNING} Server-Verifizierung",
        "panel_text": "My server's custom instructions: {role}",
        "panel_footer": "Bereitgestellt von CloudTIX",
        "button_label": "Verify with Discord",
        "dm_success_text": "Our custom welcome",
    })
    assert settings["panel_title"] == verify_store.DEFAULTS["panel_title"]
    assert settings["panel_text"] == "My server's custom instructions: {role}"
    assert settings["panel_footer"] == verify_store.DEFAULTS["panel_footer"]
    assert settings["button_label"] == verify_store.DEFAULTS["button_label"]
    assert settings["dm_success_text"] == "Our custom welcome"
    assert "verify" in verify_store.DEFAULTS["panel_text"]
    assert verify_store.DEFAULTS["verification_method"] == "oauth"


def test_public_panel_uses_english_v2_defaults_and_custom_emojis():
    async def scenario():
        guild = SimpleNamespace(id=123, name="Example Server", member_count=42,
                                get_role=lambda role_id: SimpleNamespace(name="Verified"))
        settings = {**verify_store.DEFAULTS, "verified_role_ids": [456], "verified_count": 21}
        cog = Verification.__new__(Verification)
        panel = cog.build_panel(guild, settings)
        assert isinstance(panel, ConfigurablePanel) and panel.has_components_v2()
        body = text_of(panel)
        assert "Server verification" in body and verify_store.DEFAULTS["panel_text"] in body
        assert emoji.TICK in body
        buttons = [item for item in panel.walk_children() if isinstance(item, discord.ui.Button)]
        assert buttons[0].label == "Verify" and buttons[0].url.endswith("/api/verify/start?guild=123&lang=en")
        assert len(buttons) == 1
        preview = cog.build_panel(guild, settings, preview=True)
        assert "Preview" in text_of(preview)
        assert all(item.disabled for item in preview.walk_children() if isinstance(item, discord.ui.Button))
        for tone, marker in [("success", emoji.TICK), ("warning", emoji.WARNING), ("error", emoji.CROSS_ALT)]:
            view = VCard("Verification complete" if tone == "success" else "Verification unavailable", "Please try again.", tone=tone)
            assert view.has_components_v2() and marker in text_of(view)
    asyncio.run(scenario())


def test_startup_refreshes_existing_panels_once_and_preserves_custom_text(tmp_path, monkeypatch):
    from cogs.commands import verification
    path = str(tmp_path / "verification.db")
    monkeypatch.setattr(verification, "DATABASE_PATH", path)
    async def scenario():
        async with aiosqlite.connect(path) as db:
            await verify_store.ensure_schema(db)
            await verify_store.save_settings(db, 123, {
                "enabled": True, "verification_channel_id": 5, "verified_role_id": 6,
                "panel_message_id": 7, "panel_channel_id": 5,
                "panel_title": f"{emoji.WARNING} Server-Verifizierung",
                "panel_text": "My custom instructions remain intact.",
            })
            await verify_store.save_settings(db, 222, {
                "enabled": False, "verification_channel_id": 5, "verified_role_id": 6,
                "panel_message_id": 8, "panel_channel_id": 5,
            })
        message = SimpleNamespace(edit=AsyncMock())
        channel = SimpleNamespace(fetch_message=AsyncMock(return_value=message))
        guild = SimpleNamespace(id=123, name="Example Server", member_count=42,
            get_role=lambda role_id: SimpleNamespace(name="Verified"), get_channel=lambda channel_id: channel)
        cog = Verification.__new__(Verification)
        cog.bot = SimpleNamespace(get_guild=lambda guild_id: guild)
        cog._panels_refreshed = False
        await cog.on_ready()
        await cog.on_ready()
        channel.fetch_message.assert_awaited_once_with(7)
        message.edit.assert_awaited_once()
        kwargs = message.edit.call_args.kwargs
        assert kwargs["content"] is None and kwargs["embeds"] == []
        assert kwargs["view"].has_components_v2()
        body = text_of(kwargs["view"])
        assert "Server verification" in body and "My custom instructions remain intact." in body
    asyncio.run(asyncio.wait_for(scenario(), timeout=10))


def test_previous_english_stock_migrates_but_custom_english_stays():
    migrated = verify_store.normalise({
        "panel_title": f"{emoji.TICK} Server verification",
        "panel_text": "Please use the button below to verify and access the server.",
        "panel_footer": "Powered by CloudTIX Bot", "button_label": "Verify",
    })
    for key in ("panel_title", "panel_text", "panel_footer", "button_label"):
        assert migrated[key] == verify_store.DEFAULTS[key]
    custom = {"panel_title": "Welcome to our community", "panel_text": "Read our custom guide first.",
              "panel_footer": "Our team", "button_label": "Join our server"}
    assert all(verify_store.normalise(custom)[key] == value for key, value in custom.items())


def test_panel_refresh_retries_transient_failures_without_duplicates(tmp_path, monkeypatch):
    from cogs.commands import verification
    path = str(tmp_path / 'verify-retry.db')
    monkeypatch.setattr(verification, 'DATABASE_PATH', path)
    async def scenario():
        async with aiosqlite.connect(path) as db:
            await verify_store.ensure_schema(db)
            await verify_store.save_settings(db, 123, {'enabled': True, 'verification_channel_id': 5,
                'verified_role_id': 6, 'panel_message_id': 7, 'panel_channel_id': 5})
        failure = discord.Forbidden(SimpleNamespace(status=403, reason='Forbidden'), 'Temporary rejection')
        message = SimpleNamespace(edit=AsyncMock(side_effect=[failure, None]))
        channel = SimpleNamespace(fetch_message=AsyncMock(return_value=message))
        guild = SimpleNamespace(id=123, name='Local test', member_count=42,
            get_role=lambda rid: SimpleNamespace(name='Verified'), get_channel=lambda cid: channel)
        cog = Verification.__new__(Verification)
        cog.bot = SimpleNamespace(get_guild=lambda gid: guild)
        await cog.refresh()
        assert message.edit.await_count == 1
        await cog.refresh()
        await cog.refresh()
        assert message.edit.await_count == 2
        buttons = [item for item in message.edit.call_args.kwargs['view'].walk_children() if isinstance(item, discord.ui.Button)]
        assert buttons[0].url == 'https://cloudtix.vercel.app/api/verify/start?guild=123&lang=en'
    asyncio.run(asyncio.wait_for(scenario(), timeout=10))


def test_banner_and_template_follow_setup_instead_of_separate_language_buttons(monkeypatch):
    from pathlib import Path
    from utils import guild_locale
    root = Path(__file__).resolve().parents[2]
    monkeypatch.setattr(guild_locale, "_languages", {123: "en"})
    assert verify_store.panel_banner_url(123).endswith("/verify-cloudtix-v2.gif")
    guild_locale._languages[123] = "de"
    assert verify_store.panel_banner_url(123).endswith("/verify-cloudtix-de-v2.gif")
    dashboard = (root / "dashboard/components/dashboard/verify-panel.tsx").read_text()
    assert "Deutsche Vorlage verwenden" not in dashboard
    assert "Englische Vorlage verwenden" not in dashboard
    assert '/dashboard/guild/${guildId}/setup' in dashboard
    assert 'de ? "/verify-cloudtix-de-v2.gif" : "/verify-cloudtix-v2.gif"' in dashboard


def test_web_receipt_separates_member_actions_from_staff_audit():
    from utils.verification_cards import Receipt, audit_card

    async def scenario():
        receipt = Receipt("check", "Verification complete", "Welcome", guild_id=123, extra="Member")
        buttons = [item for item in receipt.walk_children() if isinstance(item, discord.ui.Button)]
        assert [item.url for item in buttons] == ["https://discord.com/channels/123"]
        log = audit_card(456, "Verifizierung abgelehnt", "Mindestalter", symbol="cross")
        assert log.to_components()[0]["type"] == 17
        assert "<@456>" in text_of(log) and "Mindestalter" in text_of(log)
        assert not any(isinstance(item, discord.ui.Button) for item in log.walk_children())
        assert len(text_of(Receipt("cross", "Blocked", "x" * 5000))) < 4000

    asyncio.run(scenario())


def test_verify_gif_attachment_roundtrip():
    import base64, io
    from PIL import Image
    from utils import verify_store
    from utils.teamlist_media import decode_upload
    data=io.BytesIO()
    Image.new("RGB",(32,32),"red").save(data,format="GIF",save_all=True,
        append_images=[Image.new("RGB",(32,32),"blue")],duration=100,loop=0)
    value="data:image/gif;base64,"+base64.b64encode(data.getvalue()).decode()
    assert decode_upload({"data_url":value})["animated"]
    settings=verify_store.normalise({"panel_image_url":value},123)
    file=verify_store.panel_files(settings)["file"]
    assert verify_store.panel_art(settings,123)=="attachment://"+file.filename
    assert file.fp.read()==data.getvalue()
    assert verify_store.panel_files(settings,True)["attachments"][0].filename==file.filename
    assert verify_store.panel_files({},True)=={"attachments":[]}
