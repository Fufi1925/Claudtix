import asyncio
import sqlite3

import pytest

from utils import guild_locale


@pytest.fixture
def setup_store(tmp_path, monkeypatch):
    monkeypatch.setattr(guild_locale, "DB_PATH", str(tmp_path / "prefix.db"))
    monkeypatch.setattr(guild_locale, "_languages", {})
    from utils import Tools
    invalidated = []
    monkeypatch.setattr(Tools, "invalidate_prefix_cache", invalidated.append)
    return invalidated


def test_new_server_defaults_to_english_and_preserves_existing_prefix(setup_store):
    assert guild_locale.settings(123, 10) == {"guild_id": "123", "language": "en", "prefix": ">", "seen": False}
    with sqlite3.connect(guild_locale.DB_PATH) as db:
        db.execute("INSERT INTO prefixes(guild_id,prefix) VALUES(?,?)", (456, "!"))
    assert guild_locale.settings(456, 10)["prefix"] == "!"
    assert guild_locale.language(456) == "en"


def test_setup_visits_are_scoped_to_real_user_and_server(setup_store):
    guild_locale.mark_seen(123, 10)
    assert guild_locale.settings(123, 10)["seen"]
    assert not guild_locale.settings(123, 11)["seen"]
    assert not guild_locale.settings(456, 10)["seen"]
    with pytest.raises(ValueError): guild_locale.mark_seen(123, "")


def test_language_and_prefix_save_together_and_survive_restart(setup_store):
    assert guild_locale.save(123, 10, "de", "!")["language"] == "de"
    assert setup_store == [123]
    guild_locale._languages.clear()
    guild_locale.initialize()
    assert guild_locale.language(123) == "de"
    assert guild_locale.settings(123, 10)["prefix"] == "!"
    assert guild_locale.save(123, 10, "en", "?")["language"] == "en"
    for language, prefix in (("fr", "!"), ("de", ""), ("de", "bad prefix"), ("de", "a"*11)):
        with pytest.raises(ValueError): guild_locale.save(123, 10, language, prefix)
        assert guild_locale.settings(123, 10)["language"] == "en"
        assert guild_locale.settings(123, 10)["prefix"] == "?"


def test_concurrent_guild_contexts_do_not_leak_between_languages(setup_store):
    guild_locale.save(123, 10, "de", "!")
    async def task(gid, expected):
        with guild_locale.scope(gid):
            await asyncio.sleep(.001)
            assert guild_locale.language() == expected
    async def scenario(): await asyncio.gather(task(123, "de"), task(456, "en"))
    asyncio.run(scenario())
    assert guild_locale.current_guild() is None
