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


def test_warning_confirmation_localizes_threshold_and_followup(monkeypatch):
    from cogs.commands.team_update import TeamUpdate
    from utils import team_update, team_update_store
    monkeypatch.setattr(guild_locale,'_languages',{123:'en'})
    warning=team_update.Result('warn',7)
    warning.warn_count=3;warning.followup=team_update_store.FOLLOWUP_DOWNRANK
    followup=team_update.Result('downrank',7)
    followup.given=['Moderator']
    monkeypatch.setattr(team_update,'apply_followup',AsyncMock(return_value=followup))
    async def scenario():
        interaction=SimpleNamespace(guild_id=123,guild=SimpleNamespace(id=123),user=SimpleNamespace(id=8),followup=SimpleNamespace(send=AsyncMock()))
        cog=TeamUpdate(None)
        for language in ('en','de'):
            guild_locale._languages[123]=language
            await cog._finish(interaction,warning,{'warn_threshold':3},{},SimpleNamespace(display_name='Alex'))
            text='\n'.join(item.content for item in interaction.followup.send.call_args.kwargs['view'].walk_children() if hasattr(item,'content'))
            assert ('**Warnings:** 3 of 3' if language=='en' else '**Verwarnungen:** 3 von 3') in text
            assert ('**Threshold reached** — automatically demoted.' if language=='en' else '**Schwelle erreicht** — automatisch zurückgestuft.') in text
    asyncio.run(scenario())


def test_slash_prefix_errors_and_deferred_webhooks_keep_each_server_scope(monkeypatch):
    from discord.app_commands import CommandTree
    from discord.ext.commands.bot import BotBase
    monkeypatch.setattr(guild_delivery, '_installed', False)
    monkeypatch.setattr(guild_delivery, '_adapter_installed', True)
    monkeypatch.setattr(guild_delivery, '_followups', {})
    monkeypatch.setattr(guild_locale, '_languages', {123:'de',456:'en'})
    seen = []
    async def invoke(self, interaction, *args):
        await asyncio.sleep(0)
        async def child():
            await asyncio.sleep(0)
            return guild_locale.language()
        seen.append((interaction.guild_id, guild_locale.language(), await asyncio.create_task(child())))
    monkeypatch.setattr(CommandTree, '_call', invoke)
    monkeypatch.setattr(CommandTree, '_dispatch_error', invoke)
    monkeypatch.setattr(BotBase, 'invoke', invoke)
    async def scenario():
        bot = SimpleNamespace(_run_event=AsyncMock(), http=SimpleNamespace(request=AsyncMock()))
        guild_delivery.install(bot)
        a = SimpleNamespace(guild_id=123, channel_id=7, token='test-de')
        b = SimpleNamespace(guild_id=456, channel_id=8, token='test-en')
        await asyncio.gather(CommandTree._call(None,a), CommandTree._call(None,b), CommandTree._dispatch_error(None,a,Exception()), BotBase.invoke(None,b))
        assert sorted(seen) == [(123,'de','de'),(123,'de','de'),(456,'en','en'),(456,'en','en')]
        assert guild_locale.current_guild() is None
        webhook = SimpleNamespace(guild_id=None, token='test-de')
        with guild_locale.scope(456):
            assert guild_delivery._webhook_guild(webhook) == 123
            route=Route('POST','/webhooks/{webhook_id}/{webhook_token}',webhook_id=1,webhook_token='test-de')
            payload=guild_delivery.transform(route,{'json':{'content':'Ticket successfully closed and archived.'}})['json']
            assert payload['content']=='Ticket wurde erfolgreich geschlossen und archiviert.'
        guild_delivery._followups['expired']=(123,0)
        assert guild_delivery._followup_guild('expired') is None
        assert 'expired' not in guild_delivery._followups
    asyncio.run(scenario())


def test_short_markdown_and_conditional_confirmations_preserve_names_and_ids():
    icon='<:neutral_check:123456789012345678>'
    source=f'{icon} Gegeben: **Welcome**\n{icon} Angekündigt in <#123456789012345679>'
    english=f'{icon} Assigned: **Welcome**\n{icon} Announced in <#123456789012345679>'
    assert guild_i18n.translate(source,'en')==english
    assert guild_i18n.translate(english,'de')==source
    assert guild_i18n.translate('VC is now 🔒 locked!','de')=='Der Sprachkanal ist jetzt 🔒 gesperrt!'
    assert guild_i18n.translate('VC is now 🔓 unlocked!','de')=='Der Sprachkanal ist jetzt 🔓 entsperrt!'
    assert guild_i18n.translate('**Gegeben: **Welcome****','en')=='**Assigned: **Welcome****'
    assert guild_i18n.translate('Autoplay enabled by **Alex**.','de')=='Autoplay von **Alex** aktiviert.'
    assert guild_i18n.translate('Title updated.','de')=='Überschrift aktualisiert.'


def test_team_private_confirmation_uses_server_language_and_protects_user_names(monkeypatch):
    from cogs.commands.team_update import TeamUpdate
    from utils import team_update, team_update_copy
    monkeypatch.setattr(guild_locale,'_languages',{123:'en'})
    async def scenario():
        cog=TeamUpdate(None)
        interaction=SimpleNamespace(guild_id=123,followup=SimpleNamespace(send=AsyncMock()))
        result=team_update.Result('uprank',7)
        result.given=['Willkommen'];result.removed=['Welcome'];result.announced=True;result.channel_id='456';result.dm_sent=True
        for lang in ('en','de'):
            guild_locale._languages[123]=lang
            await cog._finish(interaction,result,{'dm_user':True},{},SimpleNamespace(display_name='Warnings'))
            sent=interaction.followup.send.call_args.kwargs
            view=sent['view'];text='\n'.join(i.content for i in view.walk_children() if hasattr(i,'content'))
            assert team_update_copy.TITLES[lang]['uprank']+': Warnings' in text
            assert ('Assigned:' if lang=='en' else 'Gegeben:') in text
            assert ('DM delivered' if lang=='en' else 'DM zugestellt') in text
            assert '**Willkommen**' in text and '**Welcome**' in text and sent['ephemeral']
            translated=guild_i18n.payload({'components':view.to_components()},'de' if lang=='en' else 'en',guild_i18n.protect(view))
            assert translated['components']==view.to_components()
    asyncio.run(scenario())
