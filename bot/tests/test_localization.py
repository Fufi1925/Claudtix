"""Übersetzungskatalog, Slash-Befehle und Sprachwahl von Bot und Website."""
import asyncio
import importlib.util
from pathlib import Path
import sys

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bot"))

spec = importlib.util.spec_from_file_location("localization", ROOT / "tools/localization.py")
L = importlib.util.module_from_spec(spec)
spec.loader.exec_module(L)


def data(**rows):
    return {"phrases": [], "patterns": [], "messages": [], "website": [], **rows}


def test_language_files_follow_all_rules_and_are_built():
    assert L.check_files(L.sources()) == []


@pytest.mark.parametrize("row, reason", [
    (["Saved", "Saved", ""], "leere Übersetzung"),
    (["Hi {0}", "Hi {0}", "Hallo {1}"], "Platzhalter unterscheiden sich"),
    (["Saved"], "ungültiger Eintrag"),
    (["Save", "Save", "Klicken Sie hier"], "förmliche Anrede"),
    (["Button", "Button", "Knopf drücken"], "Terminologie: Button"),
    (["Left the guild", "Left the guild", "Hat den Server verlassen"], "Terminologie: server"),
])
def test_broken_entries_are_reported(row, reason):
    assert any(reason in error for error in L.check_data(data(messages=[row]), []))


def test_duplicate_keys_are_reported():
    rows = [["Save", "Save", "Speichern"], ["Save", "Save", "Sichern"]]
    assert any("doppelter Schlüssel" in error for error in L.check_data(data(messages=rows), []))


def test_log_wording_uses_complete_sentences():
    from utils.guild_i18n import translate
    assert translate("Member left the server", "de") == "Mitglied hat den Server verlassen"
    assert translate("Mitglied hat den Server verlassen", "en") == "Member left the server"
    # Selbst geschriebene Texte bleiben unverändert.
    assert translate("Unser Sommerfest startet um 18 Uhr", "en") == "Unser Sommerfest startet um 18 Uhr"


def test_guild_and_user_language_stay_separate():
    from utils import guild_i18n, guild_locale
    before = dict(guild_locale._languages)
    try:
        guild_locale._languages.update({11: "de", 22: "en"})
        assert guild_i18n.text("Member left the server", 11) == "Mitglied hat den Server verlassen"
        assert guild_i18n.text("Member left the server", 22) == "Member left the server"
        # Ohne gespeicherte Auswahl gilt Englisch.
        assert guild_i18n.text("Mitglied hat den Server verlassen", 33) == "Member left the server"
        guild_locale._languages[11] = "en"
        assert guild_i18n.text("Member left the server", 11) == "Member left the server"
    finally:
        guild_locale._languages.clear()
        guild_locale._languages.update(before)


def test_slash_commands_are_english_with_german_localisation():
    import discord
    from discord import app_commands
    from discord.ext import commands
    from utils.command_metadata import refresh_command_metadata

    async def scenario():
        bot = commands.Bot(command_prefix=">", intents=discord.Intents.none(), help_command=None)

        @bot.hybrid_command(name="poll")
        async def poll(ctx, *, message: str):
            pass

        @bot.tree.command(name="warn", description="Verwarnt einen Nutzer auf dem Server")
        @app_commands.choices(art=[app_commands.Choice(name="Aktiviert", value="on")])
        async def warn(interaction, reason: str, art: str):
            pass

        await refresh_command_metadata(bot)
        await refresh_command_metadata(bot)
        payload = {c.name: await c.get_translated_payload(bot.tree, bot.tree.translator) for c in bot.tree.get_commands()}
        await bot.close()
        return payload

    payload = asyncio.run(scenario())
    assert payload["poll"]["description"] == "Creates a poll in this channel."
    assert payload["poll"]["description_localizations"] == {"de": "Erstellt eine Umfrage in diesem Kanal."}
    question = payload["poll"]["options"][0]
    assert (question["description"], question["description_localizations"]["de"]) == ("The poll question", "Die Frage der Umfrage")
    assert payload["warn"]["description"] == "Warns a user in the server"
    reason, choice = payload["warn"]["options"]
    assert (reason["description"], reason["description_localizations"]["de"]) == ("Reason", "Grund")
    assert choice["choices"][0]["name"] == "Enabled" and choice["choices"][0]["value"] == "on"
    assert choice["choices"][0]["name_localizations"]["de"] == "Aktiviert"


def test_server_written_command_texts_stay_untouched():
    from cogs.events import custom_commands_service as service
    assert "auto_locale_strings=False" in Path(service.__file__).read_text(encoding="utf-8")


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-q"]))
