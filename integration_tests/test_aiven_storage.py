"""Integration tests require a disposable PostgreSQL server with verified TLS.

Set CLOUDTIX_TEST_POSTGRES_URL and CLOUDTIX_TEST_CA (PEM file path). Production
Production scopes are never used. No Discord login is performed.
"""
from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import uuid
import zipfile

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "bot"))
from database import runtime, store
from database.deploy_backup import BackupError, create_snapshot, verify_snapshot
from database.migration import activate, capture_legacy, validate_legacy
from database.postgres import ConfigurationError, Settings, connection


def legacy_zip(files):
    buffer = io.BytesIO()
    metadata = {"archiv_version": 2, "vollstaendig": True, "sha256": {}}
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in files.items():
            archive.writestr(name, data)
            metadata["sha256"][name] = hashlib.sha256(data).hexdigest()
        archive.writestr("umzug-info.json", json.dumps(metadata))
    return buffer.getvalue()


def sqlite_payload(tmp_path, values=None):
    path = tmp_path / (uuid.uuid4().hex + ".db")
    db = runtime.native_connect(path)
    db.executescript("CREATE TABLE people (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, extra BLOB, discord_id INTEGER UNIQUE); CREATE INDEX people_name ON people(name);")
    db.executemany("INSERT INTO people(name,extra,discord_id) VALUES (?,?,?)", values or [("Cloudy", b"\x00\xff", 1303627964734246944)])
    db.commit()
    db.close()
    return path.read_bytes()


@pytest.fixture
def pg(monkeypatch, tmp_path):
    url = os.environ.get("CLOUDTIX_TEST_POSTGRES_URL")
    ca = os.environ.get("CLOUDTIX_TEST_CA")
    if not url or not ca:
        pytest.fail("Disposable TLS PostgreSQL test configuration is required; tests are not silently skipped")
    monkeypatch.delenv("RAILWAY_ENVIRONMENT_ID", raising=False)
    monkeypatch.setenv("RAILWAY_SERVICE_ID", "integration-" + uuid.uuid4().hex)
    monkeypatch.setenv("AIVEN_DATABASE_URL", url)
    monkeypatch.setenv("AIVEN_CA_CERT", Path(ca).read_text())
    root = tmp_path / "volume"
    root.mkdir()
    monkeypatch.setenv("DATA_DIR", str(root))
    monkeypatch.delenv("LOUCKUP_DB_PATH", raising=False)
    store.shutdown()
    with store.transaction() as db:
        store.ensure_schema(db)
    yield root
    sqlite3.connect = runtime.native_connect
    runtime._installed = False
    store.shutdown()
    runtime._cache.clear()
    runtime._cache_size = 0


def seed_handoff(payload):
    validate_legacy(payload)
    with store.transaction() as db:
        db.execute("INSERT INTO public.cloudtix_legacy_handoffs(scope,sha256,payload) VALUES (%s,%s,%s)", (store.scope(), hashlib.sha256(payload).hexdigest(), payload))


def imported(pg, tmp_path):
    seed_handoff(legacy_zip({"db/people.db": sqlite_payload(tmp_path), "ignore.json": b'{"guilds":{}}', "db/template_secret.key": b"test-key-never-production"}))
    result = activate()
    runtime.install_if_enabled()
    return pg / "db" / "people.db", result


def test_free_hosting_hydrates_existing_scope_without_remote_write(pg, tmp_path, monkeypatch):
    from database.hosting import hydrate_existing_scope
    imported(pg, tmp_path)
    selected = store.scope()
    monkeypatch.setenv("CLOUDTIX_STORAGE_SCOPE", selected)
    target = tmp_path / "new-host"
    with connection(read_only=True) as db:
        before = db.execute("SELECT path,sha256,revision FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY path", (selected,)).fetchall()
    result = hydrate_existing_scope(target)
    assert result == {"databases": 1, "state_files": 2, "remote_writes": 0}
    assert (target / "db/template_secret.key").read_bytes() == b"test-key-never-production"
    monkeypatch.setenv("DATA_DIR", str(target))
    with sqlite3.connect(target / "db/people.db") as local:
        assert local.execute("SELECT name FROM people").fetchone() == ("Cloudy",)
    with connection(read_only=True) as db:
        assert db.execute("SELECT path,sha256,revision FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY path", (selected,)).fetchall() == before


def test_free_hosting_requires_existing_explicit_scope(pg, tmp_path, monkeypatch):
    from database.hosting import hydrate_existing_scope
    imported(pg, tmp_path)
    with pytest.raises(ConfigurationError, match="fehlt"):
        hydrate_existing_scope(tmp_path / "missing")
    monkeypatch.setenv("CLOUDTIX_STORAGE_SCOPE", "0" * 64)
    with pytest.raises(ConfigurationError, match="nicht bereit"):
        hydrate_existing_scope(tmp_path / "wrong")
    assert not (tmp_path / "wrong").exists()


def test_free_hosting_refuses_custom_bot_migration_without_changing_it(pg, tmp_path, monkeypatch):
    from database.hosting import hydrate_existing_scope
    imported(pg, tmp_path)
    with sqlite3.connect(pg / "db/custom_bots.db") as db:
        db.execute("CREATE TABLE custom_bots(token_encrypted TEXT)")
        db.execute("INSERT INTO custom_bots VALUES ('synthetic-encrypted-not-token')")
    monkeypatch.setenv("CLOUDTIX_STORAGE_SCOPE", store.scope())
    with pytest.raises(ConfigurationError, match="Custom-Bot"):
        hydrate_existing_scope(tmp_path / "blocked")
    assert not (tmp_path / "blocked").exists()
    with sqlite3.connect(pg / "db/custom_bots.db") as db:
        assert db.execute("SELECT count(*) FROM custom_bots").fetchone() == (1,)


def test_first_import_preserves_values_indexes_and_key(pg, tmp_path):
    path, result = imported(pg, tmp_path)
    assert (result["databases"], result["tables"], result["rows"]) == (1, 1, 1)
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name,extra,discord_id FROM people").fetchall() == [("Cloudy", b"\x00\xff", 1303627964734246944)]
        assert db.execute("SELECT name FROM sqlite_master WHERE type='index' AND name='people_name'").fetchone()
    assert (pg / "db/template_secret.key").read_bytes() == b"test-key-never-production"


def test_volume_newer_than_handoff_wins(pg, tmp_path):
    old = sqlite_payload(tmp_path)
    fresh = sqlite_payload(tmp_path, [("newer", b"fresh", 987654321098765432)])
    (pg / "db").mkdir()
    (pg / "db/people.db").write_bytes(fresh)
    seed_handoff(legacy_zip({"db/people.db": old, "channels.json": b"{}"}))
    assert activate()["rows"] == 1
    runtime.install_if_enabled()
    with sqlite3.connect(pg / "db/people.db") as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "newer"


def test_wal_data_is_imported(pg, tmp_path):
    (pg / "db").mkdir()
    path = pg / "db/live.db"
    live = runtime.native_connect(path)
    try:
        live.execute("PRAGMA journal_mode=WAL")
        live.execute("CREATE TABLE events(id INTEGER PRIMARY KEY, message TEXT)")
        live.execute("INSERT INTO events VALUES (1,'confirmed WAL event')")
        live.commit()
        seed_handoff(legacy_zip({"db/people.db": sqlite_payload(tmp_path)}))
        assert activate()["databases"] == 2
    finally:
        live.close()
    runtime.install_if_enabled()
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT message FROM events").fetchone()[0] == "confirmed WAL event"


def test_no_handoff_aborts_without_creating_ready_marker(pg):
    with pytest.raises(BackupError):
        activate()
    with store.transaction() as db:
        assert not store.ready(db)
        assert db.execute("SELECT COUNT(*) FROM public.cloudtix_sqlite_images WHERE scope=%s", (store.scope(),)).fetchone()[0] == 0


def test_import_failure_rolls_back_all_images(pg, tmp_path):
    # Correct archive hashes, but one source is not a database.
    seed_handoff(legacy_zip({"db/a.db": sqlite_payload(tmp_path), "db/z.db": b"not sqlite"}))
    with pytest.raises(sqlite3.DatabaseError):
        activate()
    with store.transaction() as db:
        assert not store.ready(db)
        assert db.execute("SELECT COUNT(*) FROM public.cloudtix_sqlite_images WHERE scope=%s", (store.scope(),)).fetchone()[0] == 0


def test_commit_is_durable_after_local_cache_is_deleted(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='durable'")
    path.unlink()
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "durable"


def test_redeploy_never_reimports_old_handoff(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='after first deploy'")
    # Even a stale local cache is not a migration source after activation.
    path.write_bytes(sqlite_payload(tmp_path))
    result = activate()
    assert result["already_migrated"] is True
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "after first deploy"


def test_rollback_and_context_exception_do_not_save(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with pytest.raises(ValueError):
        with sqlite3.connect(path) as db:
            db.execute("UPDATE people SET name='must roll back'")
            raise ValueError("cancel")
    db = sqlite3.connect(path)
    db.execute("UPDATE people SET name='also roll back'")
    db.rollback()
    assert db.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"
    db.close()


def test_close_discards_uncommitted_changes(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    db = sqlite3.connect(path)
    db.execute("DELETE FROM people")
    db.close()
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT COUNT(*) FROM people").fetchone()[0] == 1


def test_many_concurrent_transactions_do_not_lose_updates(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE counter(value INTEGER NOT NULL)")
        db.execute("INSERT INTO counter VALUES (0)")
    def increment(_):
        with sqlite3.connect(path) as db:
            db.execute("BEGIN IMMEDIATE")
            value = db.execute("SELECT value FROM counter").fetchone()[0]
            db.execute("UPDATE counter SET value=?", (value + 1,))
    with ThreadPoolExecutor(max_workers=8) as executor:
        list(executor.map(increment, range(60)))
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT value FROM counter").fetchone()[0] == 60


def test_row_factory_cursor_buffer_and_lastrowid(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.row_factory = sqlite3.Row
        cursor = db.cursor()
        cursor.execute("INSERT INTO people(name) VALUES (?)", ("second",))
        assert cursor.lastrowid == 2
        cursor.execute("SELECT name FROM people ORDER BY id")
        db.execute("SELECT 1")
        assert cursor.fetchone()["name"] == "Cloudy"
        assert cursor.fetchmany(1)[0]["name"] == "second"
        assert cursor.fetchall() == []


def test_sqlite_specific_sql_is_preserved(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.executescript("CREATE TABLE data(id INTEGER PRIMARY KEY, value TEXT COLLATE NOCASE); INSERT OR IGNORE INTO data VALUES(1,'Alpha');")
        db.execute("INSERT OR REPLACE INTO data VALUES(1,'Beta')")
        assert db.execute("SELECT value FROM data WHERE value='beta' COLLATE NOCASE").fetchone()[0] == "Beta"
        assert db.execute("SELECT json_extract('{\"x\":2}','$.x')").fetchone()[0] == 2
        assert len(db.execute("PRAGMA table_info(data)").fetchall()) == 2
        assert db.execute("SELECT strftime('%Y',0,'unixepoch')").fetchone()[0] == "1970"


def test_readonly_managed_uri_rejects_write(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    try:
        assert db.execute("SELECT COUNT(*) FROM people").fetchone()[0] == 1
        with pytest.raises(sqlite3.OperationalError):
            db.execute("DELETE FROM people")
    finally:
        db.close()


def test_orphaned_ticket_recovery_is_committed_to_postgres_and_survives_reconnect(pg, tmp_path, monkeypatch):
    from datetime import datetime, timezone
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    import discord
    imported(pg, tmp_path)
    from cogs.commands import ticket
    from utils.panels import from_embed
    path = str(pg/'db/ticket.db')
    db = ticket.TicketDatabase(path)
    db.execute('CREATE TABLE ticket_panels(panel_id INTEGER PRIMARY KEY,guild_id INTEGER,staff_roles TEXT)')
    db.execute("INSERT INTO guild_configs(guild_id,staff_roles) VALUES(42,'12')")
    db.execute("INSERT INTO ticket_categories(category_id,guild_id,name,discord_category_id) VALUES(1,42,'Support',8)")
    db.execute('INSERT INTO user_ticket_counts VALUES(42,99,1)')
    cog = ticket.TicketCog.__new__(ticket.TicketCog)
    cog.db, cog._action_locks = db, {}
    guild = SimpleNamespace(id=42,get_role=lambda _:None)
    channel = SimpleNamespace(id=123,guild=guild,category_id=8,send=AsyncMock())
    cog.bot = SimpleNamespace(user=SimpleNamespace(id=66),get_guild=lambda _:guild,
        get_channel=lambda _:None,fetch_channel=AsyncMock(return_value=channel))
    async def exercise():
        embed = discord.Embed(title='Ticket #0001')
        for name,value in (('Case ID','`T-42-0001`'),('Category','Support'),('Creator','<@99>')):
            embed.add_field(name=name,value=value,inline=False)
        card = from_embed(embed,ticket.TicketActionsView(cog,123,1))
        source = SimpleNamespace(id=456,author=SimpleNamespace(id=66),embeds=[],created_at=datetime.now(timezone.utc),
            components=[SimpleNamespace(to_dict=lambda raw=raw:raw) for raw in card.to_components()])
        async def history(**kwargs):
            yield source
        channel.history = history
        done = False
        async def defer(**kwargs):
            nonlocal done
            done = True
        interaction = SimpleNamespace(guild=guild,guild_id=42,channel=channel,channel_id=123,
            user=SimpleNamespace(id=77,mention='<@77>',guild_permissions=SimpleNamespace(administrator=False),roles=[SimpleNamespace(id=12)]),
            data={'custom_id':'t_claim','component_type':2},extras={},message=source,
            response=SimpleNamespace(is_done=lambda:done,defer=defer),followup=SimpleNamespace(send=AsyncMock()))
        # The actual action dispatcher repairs first, then runs claim's real SQL.
        await cog._dispatch_ticket_button(interaction,'t_claim')
        recovered = db.fetchone('SELECT creator_id,claimed_by_id FROM open_tickets WHERE channel_id=123')
        assert tuple(recovered) == (99,77)
        assert db.fetchone('SELECT ticket_count FROM user_ticket_counts')[0] == 1
        await cog.reconcile_counts()  # Cache miss + successful Discord fetch.
        assert db.fetchone('SELECT COUNT(*) FROM open_tickets')[0] == 1
    try:
        asyncio.run(exercise())
        db.close()
        runtime._cache.clear()
        runtime._cache_size = 0
        reopened = ticket.TicketDatabase(path)
        try:
            assert tuple(reopened.fetchone('SELECT creator_id,claimed_by_id,category_db_id FROM open_tickets WHERE channel_id=123')) == (99,77,1)
            assert reopened.fetchone('SELECT ticket_count FROM user_ticket_counts')[0] == 1
        finally:
            reopened.close()
    finally:
        db.close()


def test_export_backup_is_plain_sqlite(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as source:
        with sqlite3.connect(tmp_path / "export.db") as target:
            source.backup(target)
            assert target.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"
            assert not isinstance(target, runtime.Connection)


def test_new_feature_database_is_created_in_postgres(pg, tmp_path):
    imported(pg, tmp_path)
    with sqlite3.connect(pg / "db/new-feature.db") as db:
        db.execute("CREATE TABLE state(id INTEGER PRIMARY KEY, value TEXT)")
        db.execute("INSERT INTO state VALUES (1,'new feature')")
    with store.transaction() as db:
        assert db.execute("SELECT revision FROM public.cloudtix_sqlite_images WHERE scope=%s AND path='db/new-feature.db'", (store.scope(),)).fetchone()[0] >= 2


def test_async_aiosqlite_context_managers(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    import aiosqlite
    async def run():
        async with aiosqlite.connect(path) as db:
            db.row_factory = aiosqlite.Row
            await db.execute("UPDATE people SET name='async'")
            await db.commit()
            async with db.execute("SELECT name FROM people") as cursor:
                assert (await cursor.fetchone())["name"] == "async"
    asyncio.run(run())


def test_two_async_connections_observe_commits(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    import aiosqlite
    async def run():
        async with aiosqlite.connect(path) as first, aiosqlite.connect(path) as second:
            await first.execute("UPDATE people SET name='other worker'")
            await first.commit()
            assert (await (await second.execute("SELECT name FROM people")).fetchone())[0] == "other worker"
    asyncio.run(run())


def test_missing_secrets_after_activation_blocks_sqlite_fallback(pg, tmp_path, monkeypatch):
    imported(pg, tmp_path)
    runtime._installed = False
    sqlite3.connect = runtime.native_connect
    monkeypatch.delenv("AIVEN_DATABASE_URL")
    monkeypatch.delenv("AIVEN_CA_CERT")
    with pytest.raises(RuntimeError, match="refusing"):
        runtime.install_if_enabled()


def test_missing_ready_marker_blocks_runtime(pg):
    with pytest.raises(RuntimeError, match="import"):
        runtime.install_if_enabled()


def test_corrupt_remote_image_is_rejected(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    runtime._cache.clear()
    with store.transaction() as db:
        db.execute("UPDATE public.cloudtix_sqlite_pages SET payload=%s WHERE scope=%s", (b"corrupt", store.scope()))
    with sqlite3.connect(path) as db:
        with pytest.raises(sqlite3.DatabaseError, match="integrity"):
            db.execute("SELECT name FROM people")


def test_json_write_is_durable_before_local_replace(pg, tmp_path):
    imported(pg, tmp_path)
    path = pg / "ignore.json"
    runtime.write_file_before_local(path, b'{"guilds":{"new":{}}}')
    # Simulates a crash between the PG commit and the filesystem replace.
    activate()
    assert json.loads(path.read_text()) == {"guilds": {"new": {}}}


def test_new_upload_on_volume_is_not_overwritten_by_old_mirror(pg, tmp_path):
    seed_handoff(legacy_zip({"db/people.db": sqlite_payload(tmp_path), "db/audio/wait.mp3": b"old audio"}))
    activate()
    audio = pg / "db/audio/wait.mp3"
    audio.write_bytes(b"new audio")
    activate()
    assert audio.read_bytes() == b"new audio"
    with store.transaction() as db:
        assert bytes(db.execute("SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path='db/audio/wait.mp3'", (store.scope(),)).fetchone()[0]) == b"new audio"


@pytest.mark.parametrize("name", ["../escape", "/absolute", "dir/../escape", "C:/escape", "dir\\escape"])
def test_archive_rejects_unsafe_paths(name):
    with pytest.raises(BackupError):
        validate_legacy(legacy_zip({name: b"data"}))


def test_archive_rejects_tampered_hash():
    payload = legacy_zip({"ignore.json": b"{}"})
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(payload)) as original, zipfile.ZipFile(out, "w") as changed:
        for name in original.namelist():
            changed.writestr(name, b"modified" if name == "ignore.json" else original.read(name))
    with pytest.raises(BackupError, match="Prüfsumme"):
        validate_legacy(out.getvalue())


def test_ssl_configuration_errors_do_not_expose_credentials(monkeypatch):
    monkeypatch.setenv("AIVEN_DATABASE_URL", "postgres://secret-user:secret-password@host:bad/db")
    monkeypatch.setenv("AIVEN_CA_CERT", "invalid")
    with pytest.raises(ConfigurationError) as error:
        Settings.from_environment()
    assert "secret-password" not in str(error.value)
    assert "secret-user" not in str(error.value)


def test_postgres_tls_is_actually_enabled(pg):
    with connection(read_only=True) as db:
        assert db.execute("SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()").fetchone()[0] is True


def test_scope_isolation(pg, tmp_path, monkeypatch):
    path, _ = imported(pg, tmp_path)
    monkeypatch.setenv("RAILWAY_SERVICE_ID", "other-service-" + uuid.uuid4().hex)
    with sqlite3.connect(path) as db:
        with pytest.raises(sqlite3.OperationalError, match="incomplete"):
            db.execute("SELECT name FROM people")


def test_snapshot_after_migration_reads_postgres(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='latest remote data'")
    result = create_snapshot(pg, tmp_path / "snapshot.zip")
    assert result["rows"] == 1
    verify_snapshot((tmp_path / "snapshot.zip").read_bytes())


def test_explicit_database_restore_changes_authoritative_data(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    replacement = sqlite_payload(tmp_path, [("restored intentionally", b"restored", 5)])
    assert runtime.restore_payload(path, replacement) is True
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "restored intentionally"


def test_failed_restore_preserves_remote_data(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with pytest.raises(sqlite3.DatabaseError):
        runtime.restore_payload(path, b"not SQLite")
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"


def test_missing_volume_secrets_do_not_reveal_password(pg, monkeypatch):
    monkeypatch.setenv("AIVEN_DATABASE_URL", "postgres://very-private-password@bad")
    with pytest.raises(ConfigurationError) as error:
        Settings.from_environment()
    assert "very-private-password" not in str(error.value)


def test_predeploy_captures_fresh_legacy_archive(pg, tmp_path, monkeypatch):
    import httpx
    payload = legacy_zip({"db/people.db": sqlite_payload(tmp_path), "ignore.json": b"{}"})
    requested = []
    original = httpx.Client
    def handler(request):
        requested.append(request)
        return httpx.Response(200, content=payload)
    monkeypatch.setattr(httpx, "Client", lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs))
    assert capture_legacy("https://cloudtix.example", "test-only-key")["captured"] is True
    assert str(requested[0].url) == "https://cloudtix.example/api/v1/admin/umzug/download"
    assert requested[0].headers["Authorization"] == "Bearer test-only-key"
    assert activate()["rows"] == 1


def test_predeploy_does_not_follow_redirect_with_secret(pg, monkeypatch):
    import httpx
    original = httpx.Client
    requested = []
    def handler(request):
        requested.append(request)
        return httpx.Response(302, headers={"Location": "https://untrusted.example"})
    monkeypatch.setattr(httpx, "Client", lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs))
    with pytest.raises(BackupError):
        capture_legacy("https://cloudtix.example", "test-only-key")
    assert len(requested) == 1


def test_predeploy_is_idempotent_without_contacting_old_bot(pg, tmp_path, monkeypatch):
    imported(pg, tmp_path)
    import httpx
    def no_request(**kwargs):
        raise AssertionError("Old bot must not be contacted after activation")
    monkeypatch.setattr(httpx, "Client", no_request)
    assert capture_legacy("https://cloudtix.example", "test-only-key")["already_migrated"] is True


def test_restart_subprocess_uses_committed_remote_state(pg, tmp_path):
    import subprocess
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='survives process restart'")
    path.unlink()
    command = "import sys,sqlite3;sys.path.insert(0,'bot');from database.runtime import install_if_enabled;install_if_enabled();db=sqlite3.connect(sys.argv[1]);print(db.execute('SELECT name FROM people').fetchone()[0]);db.close()"
    result = subprocess.run([sys.executable, "-c", command, str(path)], cwd=ROOT, capture_output=True, text=True, timeout=20)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "survives process restart"


def test_remote_failure_does_not_write_only_to_cache(pg, tmp_path, monkeypatch):
    path, _ = imported(pg, tmp_path)
    original = path.read_bytes()
    def unavailable(*args, **kwargs):
        raise ConnectionError("simulated PostgreSQL outage")
    monkeypatch.setattr(store.pool(), "getconn", unavailable)
    db = sqlite3.connect(path)
    with pytest.raises(ConnectionError):
        db.execute("UPDATE people SET name='must never save only locally'")
    db.close()
    assert path.read_bytes() == original


def test_commit_failure_is_reported_and_not_reused_as_success(pg, tmp_path, monkeypatch):
    path, _ = imported(pg, tmp_path)
    db = sqlite3.connect(path)
    db.execute("UPDATE people SET name='not acknowledged'")
    remote = db._postgres
    original = remote.commit
    calls = []
    def fail_once():
        calls.append(1)
        raise ConnectionError("simulated network failure at commit")
    monkeypatch.setattr(remote, "commit", fail_once)
    with pytest.raises(ConnectionError):
        db.commit()
    monkeypatch.setattr(remote, "commit", original)
    assert db.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"
    db.close()


def test_full_prestart_command_migrates_and_secures_snapshot(pg, tmp_path):
    import subprocess
    seed_handoff(legacy_zip({"db/people.db": sqlite_payload(tmp_path), "ignore.json": b"{}"}))
    result = subprocess.run([sys.executable, "tools/aiven_deploy_backup.py", "--before-start"], cwd=ROOT, capture_output=True, text=True, timeout=30)
    assert result.returncode == 0, result.stderr
    assert "postgresql-sqlite-images" in result.stdout
    with store.transaction() as db:
        assert store.ready(db)
        assert db.execute("SELECT COUNT(*) FROM public.cloudtix_deploy_backups WHERE source_id=%s", (store.scope(),)).fetchone()[0] == 1


def test_empty_managed_database_and_explicit_autocommit(pg, tmp_path):
    imported(pg, tmp_path)
    with sqlite3.connect(pg / "db/empty.db", isolation_level=None) as db:
        db.execute("CREATE TABLE values_list(value INTEGER)")
        db.execute("INSERT INTO values_list VALUES (1)")
    with sqlite3.connect(pg / "db/empty.db") as db:
        assert db.execute("SELECT value FROM values_list").fetchone()[0] == 1


def test_new_connection_sees_external_worker_changes(pg, tmp_path):
    import subprocess
    path, _ = imported(pg, tmp_path)
    db = sqlite3.connect(path)
    assert db.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"
    command = "import sys,sqlite3;sys.path.insert(0,'bot');from database.runtime import install_if_enabled;install_if_enabled();db=sqlite3.connect(sys.argv[1]);db.execute(\"UPDATE people SET name='custom worker'\");db.commit();db.close()"
    result = subprocess.run([sys.executable, "-c", command, str(path)], cwd=ROOT, capture_output=True, text=True, timeout=20)
    assert result.returncode == 0, result.stderr
    assert db.execute("SELECT name FROM people").fetchone()[0] == "custom worker"
    db.close()


def test_files_created_after_first_deploy_are_uploaded(pg, tmp_path):
    imported(pg, tmp_path)
    path = pg / "db/new-upload.gif"
    path.write_bytes(b"new uploaded file")
    activate()
    with store.transaction() as db:
        assert bytes(db.execute("SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path='db/new-upload.gif'", (store.scope(),)).fetchone()[0]) == b"new uploaded file"


def test_deleted_file_on_intact_volume_is_not_resurrected(pg, tmp_path):
    seed_handoff(legacy_zip({"db/people.db": sqlite_payload(tmp_path), "db/deleted.gif": b"old upload"}))
    activate()
    path = pg / "db/deleted.gif"
    path.unlink()
    activate()
    assert not path.exists()
    with store.transaction() as db:
        assert db.execute("SELECT 1 FROM public.cloudtix_state_files WHERE scope=%s AND path='db/deleted.gif'", (store.scope(),)).fetchone() is None


def test_complete_volume_recovery_uses_postgres_not_source_archive(pg, tmp_path):
    import shutil
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='latest database'")
    shutil.rmtree(pg)
    pg.mkdir()
    assert activate()["already_migrated"] is True
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "latest database"
    assert (pg / "db/template_secret.key").read_bytes() == b"test-key-never-production"


def test_parallel_first_activation_imports_once(pg, tmp_path):
    seed_handoff(legacy_zip({"db/people.db": sqlite_payload(tmp_path)}))
    with ThreadPoolExecutor(max_workers=2) as executor:
        result = list(executor.map(lambda _: activate(), range(2)))
    assert sum(not row.get("already_migrated", False) for row in result) == 1
    with store.transaction() as db:
        assert db.execute("SELECT COUNT(*) FROM public.cloudtix_sqlite_images WHERE scope=%s", (store.scope(),)).fetchone()[0] == 1


def test_savepoints_and_integrity_errors_preserve_transaction(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("UPDATE people SET name='outer transaction'")
        db.execute("SAVEPOINT inner_work")
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("INSERT INTO people(id) VALUES(1)")
        db.execute("ROLLBACK TO inner_work")
        db.execute("RELEASE inner_work")
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "outer transaction"


def test_two_processes_cannot_overwrite_each_others_transactions(pg, tmp_path):
    import subprocess
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE counter(value INTEGER)")
        db.execute("INSERT INTO counter VALUES(0)")
    command = """
import sys,sqlite3
sys.path.insert(0,'bot')
from database.runtime import install_if_enabled
install_if_enabled()
for _ in range(20):
    with sqlite3.connect(sys.argv[1]) as db:
        db.execute('BEGIN IMMEDIATE')
        value=db.execute('SELECT value FROM counter').fetchone()[0]
        db.execute('UPDATE counter SET value=?',(value+1,))
"""
    processes = [subprocess.Popen([sys.executable, "-c", command, str(path)], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE) for _ in range(2)]
    for process in processes:
        _, errors = process.communicate(timeout=30)
        assert process.returncode == 0, errors.decode()
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT value FROM counter").fetchone()[0] == 40


def test_wrong_ca_rejects_database_connection(pg, tmp_path, monkeypatch):
    import subprocess
    import psycopg
    certificate = tmp_path / "untrusted.crt"
    # Generate a real unrelated CA without requiring the openssl CLI in a
    # minimal musl image. TLS verification must still reject its signature.
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    from datetime import datetime, timedelta, timezone
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "wrong-ca")])
    now = datetime.now(timezone.utc)
    ca = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
          .public_key(key.public_key()).serial_number(x509.random_serial_number())
          .not_valid_before(now-timedelta(minutes=1)).not_valid_after(now+timedelta(days=1))
          .add_extension(x509.BasicConstraints(ca=True,path_length=None),critical=True)
          .sign(key,hashes.SHA256()))
    certificate.write_bytes(ca.public_bytes(serialization.Encoding.PEM))
    monkeypatch.setenv("AIVEN_CA_CERT", certificate.read_text())
    with pytest.raises(psycopg.OperationalError):
        with connection(read_only=True):
            pytest.fail("Connection with wrong CA must not succeed")


def test_killed_writer_does_not_commit_partial_shift(pg, tmp_path):
    import subprocess
    path, _ = imported(pg, tmp_path)
    command = """
import os,sys,sqlite3
sys.path.insert(0,'bot')
from database.runtime import install_if_enabled
install_if_enabled()
db=sqlite3.connect(sys.argv[1])
db.execute("UPDATE people SET name='uncommitted shift'")
os._exit(17)
"""
    process = subprocess.run([sys.executable, "-c", command, str(path)], cwd=ROOT, capture_output=True, timeout=20)
    assert process.returncode == 17
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"


def test_registered_missing_database_is_not_replaced_with_empty_data(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with store.transaction() as db:
        db.execute("DELETE FROM public.cloudtix_sqlite_pages WHERE scope=%s", (store.scope(),))
        db.execute("DELETE FROM public.cloudtix_sqlite_images WHERE scope=%s", (store.scope(),))
    with sqlite3.connect(path) as db:
        with pytest.raises(sqlite3.DatabaseError, match="empty replacement"):
            db.execute("SELECT name FROM people")


def test_only_changed_pages_are_rewritten(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE blocks(id INTEGER PRIMARY KEY, value BLOB)")
        db.executemany("INSERT INTO blocks VALUES(?,?)", [(index, b"x" * 4000) for index in range(100)])
    with store.transaction() as db:
        before = dict(db.execute("SELECT page,xmin::text FROM public.cloudtix_sqlite_pages WHERE scope=%s AND path='db/people.db'", (store.scope(),)).fetchall())
    with sqlite3.connect(path) as db:
        db.execute("UPDATE blocks SET value=? WHERE id=50", (b"y" * 4000,))
    with store.transaction() as db:
        after = dict(db.execute("SELECT page,xmin::text FROM public.cloudtix_sqlite_pages WHERE scope=%s AND path='db/people.db'", (store.scope(),)).fetchall())
    assert len(before) > 50
    assert 0 < sum(before[page] != after[page] for page in before) < len(before) // 2


def test_vacuum_removes_obsolete_remote_pages(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE blocks(value BLOB)")
        db.executemany("INSERT INTO blocks VALUES(?)", [(b"z" * 4000,) for _ in range(40)])
    with store.transaction() as db:
        before = db.execute("SELECT COUNT(*) FROM public.cloudtix_sqlite_pages WHERE scope=%s", (store.scope(),)).fetchone()[0]
    with sqlite3.connect(path) as db:
        db.execute("DELETE FROM blocks")
        db.commit()
        db.execute("VACUUM")
    with store.transaction() as db:
        after = db.execute("SELECT COUNT(*) FROM public.cloudtix_sqlite_pages WHERE scope=%s", (store.scope(),)).fetchone()[0]
        image = store.read_image(db, "db/people.db")
    assert after < before
    restored = runtime.native_connect(":memory:")
    restored.deserialize(image)
    assert restored.execute("PRAGMA quick_check").fetchall() == [("ok",)]
    assert restored.execute("SELECT COUNT(*) FROM blocks").fetchone()[0] == 0
    restored.close()


def test_existing_activity_check_and_shift_stores(pg, tmp_path, monkeypatch):
    from types import SimpleNamespace
    imported(pg, tmp_path)
    # Module bootstrap files are isolated; the actual store is explicitly
    # pointed at the managed test volume.
    monkeypatch.chdir(tmp_path)
    from utils import team_operations as teams
    monkeypatch.setattr(teams, "DB_PATH", str(pg / "db/team_operations.db"))
    monkeypatch.setattr(teams, "_schema_lock", asyncio.Lock())
    monkeypatch.setattr(teams, "_locks", {})
    async def eligible(_member):
        return True
    monkeypatch.setattr(teams, "eligible", eligible)
    member = SimpleNamespace(id=1303627964734246944, guild=SimpleNamespace(id=123))
    async def run():
        check = await teams.start_check(123, 456, member.id, "Activity", 60, [member.id, 999], "en")
        assert await teams.confirm(check, 123, member.id) is True
        assert await teams.confirm(check, 123, member.id) is False
        assert await teams.result(check) == ([member.id], [999])
        assert (await teams.set_shift(member, True))[0] is True
        assert (await teams.set_shift(member, True))[0] is False
        assert await teams.set_pause(123, member.id, True) is True
        assert await teams.set_pause(123, member.id, True) is False
        active = await teams.active_shifts(123)
        assert active[0]["user_id"] == member.id and active[0]["paused_at"] is not None
        await teams.end_shift(123, member.id)
        assert await teams.active_shifts(123) == []
        async with teams.connection() as db:
            assert (await (await db.execute("SELECT COUNT(*) FROM shift_sessions")).fetchone())[0] == 1
            assert (await (await db.execute("SELECT ended_at FROM shift_breaks")).fetchone())[0] is not None
    asyncio.run(run())


def test_existing_sticky_and_nickname_stores(pg, tmp_path, monkeypatch):
    imported(pg, tmp_path)
    monkeypatch.chdir(tmp_path)
    from utils import sticky_messages as sticky, nickname_rules as nicknames
    monkeypatch.setattr(sticky, "DB_PATH", str(pg / "db/stickymessages.db"))
    monkeypatch.setattr(sticky, "_schema_ready", False)
    monkeypatch.setattr(sticky, "_schema_lock", asyncio.Lock())
    monkeypatch.setattr(nicknames, "DB_PATH", str(pg / "db/nickname_rules.db"))
    async def run():
        settings = dict(enabled=True, delay_seconds=2, auto_delete_after=0, ignore_bots=True, ignore_commands=True, trigger_count=1)
        await sticky.save(123, 456, {"kind": "text", "content": "Persistent sticky"}, settings)
        assert (await sticky.get(123, 456))["message_content"] == "Persistent sticky"
        async with nicknames.connection() as db:
            await db.execute("INSERT INTO nickname_rules VALUES (?,?,?,?,?)", (123, 987, "[Team] ", "", 1))
            await db.commit()
        async with nicknames.connection() as db:
            rules = await nicknames.rules_for(db, 123)
            assert rules[0]["prefix"] == "[Team] "
    asyncio.run(run())


def test_live_writers_and_restart_refresh_do_not_mix_page_revisions(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE counter(value INTEGER)")
        db.execute("INSERT INTO counter VALUES(0)")
    def writer():
        for _ in range(30):
            with sqlite3.connect(path) as db:
                db.execute("UPDATE counter SET value=value+1")
    def refresh():
        for _ in range(5):
            activate()
    with ThreadPoolExecutor(max_workers=2) as executor:
        tasks = [executor.submit(writer), executor.submit(refresh)]
        for task in tasks:
            task.result(timeout=30)
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT value FROM counter").fetchone()[0] == 30


def test_shared_json_writers_and_restart_keep_latest_value(pg, tmp_path, monkeypatch):
    imported(pg, tmp_path)
    monkeypatch.chdir(tmp_path)
    from utils.shared_json import write
    path = pg / "ignore.json"
    def writer():
        for value in range(20):
            write(path, {"value": value})
    def refresh():
        for _ in range(5):
            activate()
    with ThreadPoolExecutor(max_workers=2) as executor:
        tasks = [executor.submit(writer), executor.submit(refresh)]
        for task in tasks:
            task.result(timeout=30)
    assert json.loads(path.read_text()) == {"value": 19}
    with store.transaction() as db:
        assert json.loads(bytes(db.execute("SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path='ignore.json'", (store.scope(),)).fetchone()[0])) == {"value": 19}


def test_full_export_and_intentional_restore_use_postgres(pg, tmp_path, monkeypatch):
    path, _ = imported(pg, tmp_path)
    monkeypatch.chdir(pg)
    from api import umzug
    archive = tmp_path / "export.zip"
    with archive.open("w+b") as output:
        umzug.schreibe_archiv_nach(output)
    with zipfile.ZipFile(archive) as exported:
        assert ".cloudtix-postgres-active.json" not in exported.namelist()
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='changed after backup'")
    result = umzug.spiele_datei_ein(str(archive), verifiziert_erforderlich=True)
    assert result["vollstaendig"] is True
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"


def test_legacy_sqlite_writer_remains_frozen_through_remote_commit(pg, tmp_path, monkeypatch):
    from database import migration
    (pg / "db").mkdir()
    path = pg / "db/people.db"
    path.write_bytes(sqlite_payload(tmp_path))
    seed_handoff(legacy_zip({"db/people.db": path.read_bytes()}))
    original = migration._restore_caches
    checked = []
    def verify_before_refresh(root, db, **kwargs):
        assert store.ready(db), "Remote commit must already be complete"
        legacy = runtime.native_connect(path, timeout=0.01)
        try:
            with pytest.raises(sqlite3.OperationalError, match="locked"):
                legacy.execute("BEGIN IMMEDIATE")
            checked.append(True)
        finally:
            legacy.close()
        return original(root, db, **kwargs)
    monkeypatch.setattr(migration, "_restore_caches", verify_before_refresh)
    activate()
    assert checked == [True]


def test_failed_import_releases_legacy_writer_locks(pg, tmp_path):
    (pg / "db").mkdir()
    path = pg / "db/people.db"
    path.write_bytes(sqlite_payload(tmp_path))
    original = path.read_bytes()
    seed_handoff(legacy_zip({"db/people.db": original, "db/z.db": b"broken image"}))
    with pytest.raises(sqlite3.DatabaseError):
        activate()
    with runtime.native_connect(path, timeout=0.1) as db:
        db.execute("BEGIN IMMEDIATE")
        assert db.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"
        db.rollback()
    assert path.read_bytes() == original


@pytest.mark.parametrize('latency', [0, 0.01])
def test_all_production_cogs_load_with_postgres_without_discord_login(pg, tmp_path, latency):
    import subprocess
    import shutil
    imported(pg, tmp_path)
    sandbox = tmp_path / "bot-copy"
    shutil.copytree(ROOT / "bot", sandbox, ignore=shutil.ignore_patterns(
        "db", "jsondb", "instructions", "tests", "__pycache__", "*.db", "*.sqlite3", "*.key", ".env*", "*.lock"
    ))
    for name in ("db", "jsondb", "instructions"):
        (pg / name).mkdir(exist_ok=True)
        (sandbox / name).symlink_to(pg / name, target_is_directory=True)
    command = """
import os,runpy,socket,sys
sys.path.insert(0,sys.argv[1])
os.environ['TOKEN']='x'
os.environ['EMOJI_SYNC']='false'
os.environ['CLOUDTIX_EMOJI_SYNC']='false'
connect=socket.socket.connect
def local_only(self,address):
    if isinstance(address,tuple) and address[0] not in ('localhost','127.0.0.1','::1'):
        raise OSError('External network disabled for cog import verification')
    return connect(self,address)
socket.socket.connect=local_only
from database.runtime import install_if_enabled
install_if_enabled()
runpy.run_path(sys.argv[2]+'/.github/scripts/boot_test.py',run_name='__main__')
"""
    import time
    from contextlib import nullcontext
    from integration_tests.latency_proxy import delayed_postgres
    environment = os.environ.copy()
    proxy = delayed_postgres(environment['AIVEN_DATABASE_URL'], latency) if latency else nullcontext(environment['AIVEN_DATABASE_URL'])
    with proxy as address:
        environment['AIVEN_DATABASE_URL'] = address
        started = time.monotonic()
        result = subprocess.run([sys.executable, "-c", command, str(sandbox), str(ROOT)], cwd=sandbox, env=environment, capture_output=True, text=True, timeout=90)
        elapsed = time.monotonic() - started
    (tmp_path / 'cog-latency-report.json').write_text(json.dumps({'response_delay_seconds': latency, 'boot_seconds': round(elapsed, 3)}))
    assert result.returncode == 0, result.stdout[-6000:] + result.stderr[-2000:]
    assert "RESULT_FAILED 0" in result.stdout
    assert elapsed < 60, 'Cog initialization exceeded the startup budget'


def test_old_sqlite_client_cannot_write_after_cutover(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    old = runtime.native_connect(path)
    try:
        with pytest.raises(sqlite3.DatabaseError, match="not a database"):
            old.execute("CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY)")
    finally:
        old.close()
    with sqlite3.connect(path) as current:
        assert current.execute("SELECT name FROM people").fetchone()[0] == "Cloudy"


def test_idle_and_closed_connections_do_not_pin_previous_postgres_images(pg, tmp_path):
    path,_ = imported(pg,tmp_path)
    retained = []
    for index in range(10):
        db = sqlite3.connect(path)
        assert db.execute('SELECT name FROM people').fetchone()[0]=='Cloudy'
        assert db._original_image is None
        db.execute('UPDATE people SET name=?',('Cloudy',))
        assert db._original_image is not None  # Active transaction still needs previous pages.
        db.commit()
        assert db._original_image is None
        db.close()
        retained.append(db)
    assert all(db._closed and db._original_image is None for db in retained)
    with sqlite3.connect(path) as db:
        assert db.execute('PRAGMA quick_check').fetchall()==[('ok',)]


def test_database_size_uses_remote_image_not_reference_size(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    assert runtime.database_size(path) > path.stat().st_size
    with store.transaction() as db:
        assert runtime.database_size(path) == len(store.read_image(db, "db/people.db"))


def test_first_import_has_verified_local_recovery_archive(pg, tmp_path):
    _, result = imported(pg, tmp_path)
    archive = pg / result["recovery_archive"]
    report = verify_snapshot(archive.read_bytes())
    assert report["sqlite_databases"] == 1 and report["rows"] == 1


def test_latest_local_sqlite_recovery_copy_is_separate_from_legacy_path(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='latest local recovery'")
    recovery = pg / "backups/pg-current/db/people.db"
    raw = runtime.native_connect(recovery)
    try:
        assert raw.execute("SELECT name FROM people").fetchone()[0] == "latest local recovery"
        assert raw.execute("PRAGMA quick_check").fetchall() == [("ok",)]
    finally:
        raw.close()


def test_repeat_start_keeps_intact_volume_marker_ready(pg, tmp_path, monkeypatch):
    from database import migration
    imported(pg, tmp_path)
    original = migration._restore_caches
    def checked(root, db, **kwargs):
        assert json.loads((root / migration.MARKER).read_text())["state"] == "ready"
        assert kwargs["recover_files"] is False
        return original(root, db, **kwargs)
    monkeypatch.setattr(migration, "_restore_caches", checked)
    assert activate()["already_migrated"] is True


def test_late_old_cache_publication_cannot_overwrite_new_recovery(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with store.transaction() as db:
        old_image = store.read_image(db, "db/people.db")
        old_revision = db.execute("SELECT revision FROM public.cloudtix_sqlite_images WHERE scope=%s AND path='db/people.db'", (store.scope(),)).fetchone()[0]
    with sqlite3.connect(path) as db:
        db.execute("UPDATE people SET name='newest recovery'")
    runtime.materialize_database(path, "db/people.db", old_revision, hashlib.sha256(old_image).hexdigest(), old_image)
    recovery = runtime.native_connect(pg / "backups/pg-current/db/people.db")
    try:
        assert recovery.execute("SELECT name FROM people").fetchone()[0] == "newest recovery"
    finally:
        recovery.close()


def test_custom_nested_louckup_path_is_not_rewritten_as_legacy(pg, tmp_path, monkeypatch):
    path = pg / "louckup/data/louckup.db"
    path.parent.mkdir(parents=True)
    path.write_bytes(sqlite_payload(tmp_path, [("nested lookup", b"unchanged", 77)]))
    monkeypatch.setenv("LOUCKUP_DB_PATH", str(path))
    seed_handoff(legacy_zip({"db/people.db": sqlite_payload(tmp_path)}))
    activate()
    assert path.read_bytes().startswith(b"CLOUDTIX_POSTGRESQL_REFERENCE_V1\n")
    assert not (pg / "louckup/louckup.db").exists()
    runtime.install_if_enabled()
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name FROM people").fetchone()[0] == "nested lookup"


def test_low_volume_space_rolls_back_import_before_cutover(pg, tmp_path, monkeypatch):
    from database import migration
    from types import SimpleNamespace
    (pg / "db").mkdir()
    path = pg / "db/prefix.db"
    original = sqlite_payload(tmp_path)
    path.write_bytes(original)
    seed_handoff(legacy_zip({"db/prefix.db": original}))
    monkeypatch.setattr(migration.shutil, "disk_usage", lambda _: SimpleNamespace(free=0))
    with pytest.raises(BackupError, match="Volume-Speicher"):
        activate()
    assert path.read_bytes() == original
    with store.transaction() as db:
        assert not store.ready(db)


def test_failed_first_shadow_copy_still_blocks_legacy_bot_startup(pg, tmp_path, monkeypatch):
    (pg / "db").mkdir()
    path = pg / "db/prefix.db"
    original = sqlite_payload(tmp_path)
    path.write_bytes(original)
    seed_handoff(legacy_zip({"db/prefix.db": original}))
    materialize = runtime.materialize
    def fail_shadow(target, data):
        if "pg-current" in target.parts:
            raise OSError("simulated recovery-copy write failure")
        return materialize(target, data)
    monkeypatch.setattr(runtime, "materialize", fail_shadow)
    with pytest.raises(OSError):
        activate()
    assert path.read_bytes().startswith(b"CLOUDTIX_POSTGRESQL_REFERENCE_V1\n")
    with store.transaction() as db:
        assert store.ready(db)
        report = db.execute("SELECT manifest FROM public.cloudtix_storage_migrations WHERE scope=%s", (store.scope(),)).fetchone()[0]
    verify_snapshot((pg / report["recovery_archive"]).read_bytes())
    legacy = runtime.native_connect(path)
    try:
        with pytest.raises(sqlite3.DatabaseError, match="not a database"):
            legacy.execute("CREATE TABLE prefixes(id INTEGER)")
    finally:
        legacy.close()


def complete_legacy_volume(root, tmp_path):
    inventory = json.loads((ROOT / 'bot/database/legacy_volume_inventory.json').read_text())
    payload = sqlite_payload(tmp_path)
    for name in inventory['databases']:
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload)
    for name in inventory['state_files']:
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b'{}' if name.endswith('.json') else b'original-secret')
    return inventory


def test_missing_handoff_complete_volume_migrates_and_restarts(pg, tmp_path):
    inventory = complete_legacy_volume(pg, tmp_path)
    (pg / 'db/new-module.db').write_bytes(sqlite_payload(tmp_path))
    result = activate()
    assert result['import_source'] == 'verified-existing-volume'
    assert result['databases'] == len(inventory['databases']) + 1
    verify_snapshot((pg / result['recovery_archive']).read_bytes())
    runtime.install_if_enabled()
    with sqlite3.connect(pg / 'db/prefix.db') as db:
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'
        db.execute("UPDATE people SET name='after recovery'")
    assert activate()['already_migrated'] is True
    with sqlite3.connect(pg / 'db/prefix.db') as db:
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'after recovery'
    assert (pg / 'db/template_secret.key').read_bytes() == b'original-secret'


@pytest.mark.parametrize('missing', ['rr.db', 'j2c_data.db', 'db/premium.db', 'db/template_secret.key', 'jsondb/logging_config.json'])
def test_volume_fallback_rejects_missing_old_state(pg, tmp_path, missing):
    complete_legacy_volume(pg, tmp_path)
    (pg / missing).unlink()
    original = (pg / 'db/prefix.db').read_bytes()
    with pytest.raises(BackupError, match='Fehlende Pflichtdateien'):
        activate()
    assert (pg / 'db/prefix.db').read_bytes() == original
    with store.transaction() as db:
        assert not store.ready(db)
        assert db.execute('SELECT COUNT(*) FROM public.cloudtix_sqlite_images WHERE scope=%s', (store.scope(),)).fetchone()[0] == 0


@pytest.mark.parametrize('name,data', [('db/teamlist.db', b'broken'), ('channels.json', b'{bad'), ('db/template_secret.key', b'')])
def test_volume_fallback_rejects_corruption(pg, tmp_path, name, data):
    complete_legacy_volume(pg, tmp_path)
    (pg / name).write_bytes(data)
    original = (pg / 'db/prefix.db').read_bytes()
    with pytest.raises((BackupError, sqlite3.DatabaseError)):
        activate()
    assert (pg / 'db/prefix.db').read_bytes() == original
    with store.transaction() as db:
        assert not store.ready(db)


def test_completed_migration_does_not_require_exporter_credentials(pg, tmp_path):
    imported(pg, tmp_path)
    assert capture_legacy('', '') == {'already_migrated': True}


def test_corrupt_handoff_cannot_be_bypassed_by_volume_fallback(pg, tmp_path):
    complete_legacy_volume(pg, tmp_path)
    with store.transaction() as db:
        db.execute('INSERT INTO public.cloudtix_legacy_handoffs(scope,sha256,payload) VALUES (%s,%s,%s)', (store.scope(), 'bad', b'broken'))
    with pytest.raises(BackupError, match='beschädigt'):
        activate()
    with store.transaction() as db:
        assert not store.ready(db)


def test_volume_fallback_requires_mounted_volume_on_railway(pg, tmp_path, monkeypatch):
    from database import deploy_backup
    complete_legacy_volume(pg, tmp_path)
    monkeypatch.setenv('RAILWAY_ENVIRONMENT_ID', 'disposable-environment')
    monkeypatch.setattr(deploy_backup, '_mounted', lambda _: False)
    with pytest.raises(BackupError, match='kein erkanntes Volume'):
        activate()
    assert (pg / 'db/prefix.db').read_bytes().startswith(b'SQLite format 3')


def test_unavailable_exporter_defers_to_guarded_startup(pg, monkeypatch, capsys):
    import importlib.util
    import database.migration
    spec = importlib.util.spec_from_file_location('aiven_legacy_capture_test', ROOT / 'tools/aiven_legacy_capture.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    def unavailable(*args):
        raise RuntimeError('must-not-leak-password-or-provider-response')
    monkeypatch.setattr(database.migration, 'capture_legacy', unavailable)
    assert module.main() == 0
    output = capsys.readouterr().err
    assert 'Volume' in output
    assert 'must-not-leak' not in output


@pytest.mark.parametrize('missing', [('channels.json',), ('ignore.json',), ('channels.json', 'ignore.json')])
def test_verified_empty_legacy_state_recovers_without_losing_volume_data(pg, tmp_path, missing):
    from database.migration import LEGACY_EMPTY_STATE_RECOVERY
    complete_legacy_volume(pg, tmp_path)
    for name in missing:
        (pg / name).unlink()
    # This DB represents an update after the supplied archive was downloaded.
    live = runtime.native_connect(pg / 'db/teamlist.db')
    live.execute("UPDATE people SET name='newer live team setting'")
    live.commit()
    live.close()
    result = activate()
    assert result['recovered_empty_state'] == sorted(missing)
    assert result['empty_state_source'] == 'verified-empty-export-2026-10-18-092758'
    for name in missing:
        assert json.loads((pg / name).read_bytes()) == LEGACY_EMPTY_STATE_RECOVERY[name]
    with zipfile.ZipFile(pg / result['recovery_archive']) as archive:
        for name in missing:
            assert json.loads(archive.read(name)) == LEGACY_EMPTY_STATE_RECOVERY[name]
    runtime.install_if_enabled()
    with sqlite3.connect(pg / 'db/teamlist.db') as db:
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'newer live team setting'
    from utils.shared_json import write
    # Use the shared persistence API as the live system does after migration.
    write(pg / missing[0], {'changed_after_migration': True})
    activate()
    assert json.loads((pg / missing[0]).read_bytes()) == {'changed_after_migration': True}


def test_recovering_one_empty_file_preserves_other_existing_settings(pg, tmp_path):
    complete_legacy_volume(pg, tmp_path)
    (pg / 'ignore.json').unlink()
    existing = b'{"test-server":{"configured":"after supplied backup"}}'
    (pg / 'channels.json').write_bytes(existing)
    result = activate()
    assert result['recovered_empty_state'] == ['ignore.json']
    assert (pg / 'channels.json').read_bytes() == existing
    with store.transaction() as db:
        assert bytes(db.execute('SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path=%s', (store.scope(), 'channels.json')).fetchone()[0]) == existing


def test_failed_import_does_not_materialize_recovered_empty_defaults(pg, tmp_path):
    complete_legacy_volume(pg, tmp_path)
    (pg / 'channels.json').unlink()
    (pg / 'ignore.json').unlink()
    (pg / 'db/teamlist.db').write_bytes(b'corrupt')
    with pytest.raises(sqlite3.DatabaseError):
        activate()
    assert not (pg / 'channels.json').exists()
    assert not (pg / 'ignore.json').exists()
    with store.transaction() as db:
        assert not store.ready(db)
        assert db.execute('SELECT COUNT(*) FROM public.cloudtix_state_files WHERE scope=%s', (store.scope(),)).fetchone()[0] == 0


@pytest.mark.parametrize('payload', [b'\xff\xfe\r\x00\n\x00', b'', b'legacy file that is not JSON'])
def test_removed_birthday_file_is_preserved_without_blocking_import(pg, tmp_path, payload):
    complete_legacy_volume(pg, tmp_path)
    path = pg / 'jsondb/birthdays.json'
    path.write_bytes(payload)
    (pg / 'ignore.json').unlink()
    (pg / 'channels.json').unlink()
    result = activate()
    assert result['recovered_empty_state'] == ['channels.json', 'ignore.json']
    assert path.read_bytes() == payload
    with store.transaction() as db:
        assert bytes(db.execute('SELECT payload FROM public.cloudtix_state_files WHERE scope=%s AND path=%s', (store.scope(), 'jsondb/birthdays.json')).fetchone()[0]) == payload
    with zipfile.ZipFile(pg / result['recovery_archive']) as archive:
        assert archive.read('jsondb/birthdays.json') == payload
    assert activate()['already_migrated'] is True
    assert path.read_bytes() == payload


def test_active_invalid_json_reports_filename_without_exposing_contents(pg, tmp_path):
    complete_legacy_volume(pg, tmp_path)
    (pg / 'jsondb/logging_config.json').write_bytes(b'private-corrupt-content')
    with pytest.raises(BackupError) as error:
        activate()
    assert 'jsondb/logging_config.json' in str(error.value)
    assert 'private-corrupt-content' not in str(error.value)
    with store.transaction() as db:
        assert not store.ready(db)


def test_removed_birthday_file_is_not_required_for_migration(pg, tmp_path):
    complete_legacy_volume(pg, tmp_path)
    assert not (pg / 'jsondb/birthdays.json').exists()
    assert activate()['databases'] == 94


def test_firewall_schema_is_initialized_once_but_rules_stay_live(pg, tmp_path, monkeypatch):
    imported(pg, tmp_path)
    from utils import firewall
    monkeypatch.setattr(firewall, 'DB_PATH', str(pg / 'db/firewall.db'))
    monkeypatch.setattr(firewall, '_schema_key', None)
    initialize = firewall._initialize
    calls = []
    def counted():
        calls.append(True)
        initialize()
    monkeypatch.setattr(firewall, '_initialize', counted)
    assert firewall.settings()['enabled'] is True
    for _ in range(3):
        assert firewall.evaluate('198.51.100.11', 'GET', '/dashboard')['allowed'] is True
    assert len(calls) == 1
    firewall.add_rule('block', '198.51.100.11', 'live rule')
    assert firewall.evaluate('198.51.100.11', 'GET', '/dashboard')['allowed'] is False
    firewall.update_settings({'enabled': False})
    assert firewall.evaluate('198.51.100.11', 'GET', '/dashboard')['allowed'] is True
    assert len(calls) == 1


@pytest.mark.parametrize('path', ['/firewall/check', '/api/v1/firewall/check/'])
def test_website_firewall_does_not_wait_for_busy_bot_loop(path):
    from api.loop_bridge import BotLoopMiddleware
    from types import SimpleNamespace
    busy_loop = SimpleNamespace(is_closed=lambda: False, is_running=lambda: True)
    async def run():
        called = []
        async def app(scope, receive, send):
            assert asyncio.get_running_loop() is server_loop
            called.append(scope['path'])
        server_loop = asyncio.get_running_loop()
        middleware = BotLoopMiddleware(app, lambda: busy_loop)
        await middleware({'type': 'http', 'path': path}, None, None)
        assert called == [path]
    asyncio.run(run())


def test_firewall_check_uses_worker_thread_without_blocking_http_loop(monkeypatch):
    import httpx
    import threading
    from fastapi import FastAPI
    from api.routes import firewall as routes
    async def run():
        loop_thread = threading.get_ident()
        calls = []
        def evaluate(*args):
            calls.append(threading.get_ident())
            return {'allowed': False, 'reason': 'test rule'}
        monkeypatch.setattr(routes.firewall, 'evaluate', evaluate)
        app = FastAPI()
        app.include_router(routes.router, prefix='/firewall')
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/firewall/check', json={'ip': '198.51.100.1'})
        assert response.status_code == 200 and response.json()['allowed'] is False
        assert calls and calls[0] != loop_thread
    asyncio.run(run())


def test_prestart_snapshot_batches_images_instead_of_per_sqlite_network_calls(pg, tmp_path, monkeypatch):
    from database.deploy_backup import run_before_start
    imported(pg, tmp_path)
    def forbidden(*args):
        raise AssertionError('Per-SQLite remote access during bulk snapshot')
    monkeypatch.setattr(runtime.Connection, '_acquire', forbidden)
    report = run_before_start()
    assert report['databases'] == 1 and report['rows'] == 1


def test_bulk_snapshot_rejects_remote_corruption_even_with_warm_cache(pg, tmp_path):
    from database.deploy_backup import run_before_start
    imported(pg, tmp_path)
    with store.transaction() as db:
        db.execute('UPDATE public.cloudtix_sqlite_pages SET payload=%s WHERE scope=%s AND page=0', (b'broken', store.scope()))
    with pytest.raises(RuntimeError, match='integrity'):
        run_before_start()


@pytest.mark.parametrize('attempt', range(4))
def test_real_setup_hook_and_api_start_concurrently_with_network_latency(pg, tmp_path, attempt):
    import shutil
    import subprocess
    from integration_tests.latency_proxy import delayed_postgres
    imported(pg, tmp_path)
    sandbox = tmp_path / 'concurrent-start-bot'
    shutil.copytree(ROOT / 'bot', sandbox, ignore=shutil.ignore_patterns(
        'db', 'jsondb', 'instructions', 'tests', '__pycache__', '*.db', '*.sqlite3', '*.key', '.env*', '*.lock'
    ))
    for name in ('db', 'jsondb', 'instructions'):
        (pg / name).mkdir(exist_ok=True)
        (sandbox / name).symlink_to(pg / name, target_is_directory=True)
    environment = os.environ.copy()
    if attempt == 3:
        environment['CLOUDTIX_TEST_POSTLOGIN'] = '1'
    with delayed_postgres(environment['AIVEN_DATABASE_URL'], .01) as address:
        environment['AIVEN_DATABASE_URL'] = address
        result = subprocess.run([sys.executable, str(ROOT / 'integration_tests/startup_probe.py'), str(sandbox)],
                                cwd=sandbox, env=environment, capture_output=True, text=True, timeout=90)
    (tmp_path / 'startup-probe.log').write_text(result.stdout + result.stderr)
    assert result.returncode == 0, result.stdout[-6000:] + result.stderr[-3000:]
    report = json.loads(next(line.removeprefix('STARTUP_PROBE ') for line in result.stdout.splitlines() if line.startswith('STARTUP_PROBE ')))
    assert report['startup_seconds'] < 60
    if attempt == 3:
        assert report['guilds'] == 117
        assert report['sync_storage'] == []
        assert report['max_loop_gap'] < .5
    assert report['cogs'] >= 130
    assert report['firewall_requests'] > 0 and report['max_firewall_seconds'] < 1.5


def test_independent_firewall_still_requires_api_key(monkeypatch):
    import httpx
    from fastapi import FastAPI, Depends
    from types import SimpleNamespace
    from api.dependencies import verify_api_key
    from api.loop_bridge import BotLoopMiddleware
    from api.routes import firewall as routes
    monkeypatch.setenv('DASHBOARD_API_KEY', 'local-test-only')
    monkeypatch.setattr(routes.firewall, 'evaluate', lambda *args: {'allowed': False})
    async def run():
        app = FastAPI(dependencies=[Depends(verify_api_key)])
        app.include_router(routes.router, prefix='/firewall')
        busy = SimpleNamespace(is_closed=lambda: False, is_running=lambda: True)
        app.add_middleware(BotLoopMiddleware, loop_provider=lambda: busy)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            unauthorized = await client.post('/firewall/check', json={'ip': '198.51.100.1'})
            authorized = await client.post('/firewall/check', headers={'Authorization': 'Bearer local-test-only'}, json={'ip': '198.51.100.1'})
        assert unauthorized.status_code == 401
        assert authorized.status_code == 200 and authorized.json()['allowed'] is False
    asyncio.run(run())


def test_shared_cache_lock_wakes_other_event_loop_and_survives_cancel():
    import threading
    import time
    from utils.async_locks import CrossLoopLock
    lock = CrossLoopLock()
    async def run():
        await lock.acquire()
        started = time.monotonic()
        async def waiter():
            async with lock:
                return time.monotonic() - started
        # Release from a different thread while the waiter has no other I/O.
        timer = threading.Timer(.03, lock.release)
        timer.start()
        try:
            assert await asyncio.wait_for(waiter(), .5) < .3
        finally:
            timer.join()
        await lock.acquire()
        cancelled = asyncio.create_task(lock.acquire())
        await asyncio.sleep(.02)
        cancelled.cancel()
        with pytest.raises(asyncio.CancelledError):
            await cancelled
        lock.release()
        assert not lock.locked()
        assert await asyncio.wait_for(lock.acquire(), .1)
        lock.release()
    # The same lock must be reusable from a newly created loop, too.
    asyncio.run(run())
    asyncio.run(run())


def test_postgres_ticket_restoration_keeps_discord_loop_responsive(pg, tmp_path, monkeypatch):
    """Ready-time panel work uses the real PG adapter with delayed lock I/O."""
    import threading
    import time
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    imported(pg, tmp_path)
    from cogs.commands.ticket import TicketCog, TicketDatabase
    from cogs.commands import ticket_workflow

    path = pg / 'db/ticket.db'
    db = TicketDatabase(str(path))
    db.execute('CREATE TABLE ticket_panels(panel_id INTEGER PRIMARY KEY,guild_id INTEGER,message_id INTEGER,panel_type TEXT,select_placeholder TEXT)')
    for panel in range(1, 4):
        db.execute("INSERT INTO ticket_panels VALUES(?,42,?,'buttons','Choose')", (panel, 100+panel))
        for category in range(1, 6):
            db.execute('INSERT INTO ticket_categories(guild_id,panel_id,name,button_style) VALUES(42,?,?,1)', (panel, f'Panel {panel} category {category}'))
    assert path.read_bytes().startswith(b'CLOUDTIX_POSTGRESQL_REFERENCE_V1\n')
    cog = TicketCog.__new__(TicketCog)
    cog.db = db
    views, io_threads = [], []
    main_thread = threading.get_ident()
    gate = store.live_access_gate
    def delayed_gate(connection):
        io_threads.append(threading.get_ident())
        time.sleep(.03)
        gate(connection)
    monkeypatch.setattr(store, 'live_access_gate', delayed_gate)
    monkeypatch.setattr(ticket_workflow, 'migrate_lock_controls', AsyncMock())
    cog.reconcile_counts = AsyncMock()
    def register(view, *, message_id):
        assert threading.get_ident() == main_thread
        views.append((message_id, view))
    cog.bot = SimpleNamespace(wait_until_ready=AsyncMock(), add_view=register)

    async def restore():
        ticks = []
        done = asyncio.Event()
        async def heartbeat():
            while not done.is_set():
                ticks.append(time.monotonic())
                await asyncio.sleep(.005)
        ticker = asyncio.create_task(heartbeat())
        await asyncio.sleep(0)
        try:
            await asyncio.wait_for(cog.load_persistent_views(), 10)
        finally:
            done.set()
            await ticker
        assert len(ticks) > 10
        assert max(b-a for a,b in zip(ticks,ticks[1:])) < .15
    try:
        asyncio.run(restore())
        assert len(views) == 3
        assert all(len(view.children) == 5 for _,view in views)
        assert io_threads and all(thread != main_thread for thread in io_threads)
        assert db.fetchone('SELECT COUNT(*) FROM ticket_categories')[0] == 15
        assert path.read_bytes().startswith(b'CLOUDTIX_POSTGRESQL_REFERENCE_V1\n')
    finally:
        db.close()


@pytest.mark.parametrize('error_name', ['QueryCanceled', 'LockNotAvailable'])
def test_optional_warmup_timeout_keeps_authoritative_storage_and_verification(pg, tmp_path, monkeypatch, error_name):
    import psycopg.errors
    path, _ = imported(pg, tmp_path)
    runtime._installed = False
    runtime._cache.clear()
    runtime._cache_size = 0
    sqlite3.connect = runtime.native_connect
    read = store.read_images
    def timeout(*args):
        raise getattr(psycopg.errors, error_name)('simulated slow cache warmup')
    monkeypatch.setattr(store, 'read_images', timeout)
    assert runtime.install_if_enabled()
    assert runtime.enabled()
    assert path.read_bytes().startswith(b'CLOUDTIX_POSTGRESQL_REFERENCE_V1\n')
    monkeypatch.setattr(store, 'read_images', read)
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'
    runtime._cache.clear()
    runtime._cache_size = 0
    with store.transaction() as db:
        db.execute('UPDATE public.cloudtix_sqlite_pages SET payload=%s WHERE scope=%s AND page=0', (b'broken', store.scope()))
    with sqlite3.connect(path) as db, pytest.raises(sqlite3.DatabaseError, match='integrity'):
        db.execute('SELECT name FROM people')


def test_warmup_snapshot_allows_live_writer_without_mixing_revisions(pg, tmp_path, monkeypatch):
    path, _ = imported(pg, tmp_path)
    with store.transaction() as db:
        old_revision = db.execute('SELECT revision FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=%s', (store.scope(), 'db/people.db')).fetchone()[0]
    runtime._installed = False
    runtime._cache.clear()
    runtime._cache_size = 0
    read = store.read_images
    def update():
        with sqlite3.connect(path) as db:
            db.execute("UPDATE people SET name='committed during warmup'")
    def concurrent_read(db, metadata):
        with ThreadPoolExecutor(max_workers=1) as executor:
            executor.submit(update).result(timeout=3)
        return read(db, metadata)
    monkeypatch.setattr(store, 'read_images', concurrent_read)
    assert runtime.install_if_enabled()
    old = runtime._cached('db/people.db', old_revision)
    assert old is not None
    with runtime.native_connect(':memory:') as db:
        db.deserialize(old)
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'committed during warmup'


def test_bulk_reads_bound_transfer_size_and_reject_extra_pages(pg, tmp_path):
    imported(pg, tmp_path)
    images = {}
    for number, length in enumerate((400_000, 400_000, 400_000, 2_500_000)):
        with runtime.native_connect(':memory:') as db:
            db.execute('CREATE TABLE data(payload BLOB)')
            db.execute('INSERT INTO data VALUES(?)', (b'x'*length,))
            db.commit()
            images[f'db/bulk-{number}.db'] = db.serialize()
    with store.transaction() as db:
        for path, payload in images.items():
            store.write_image(db, path, payload)
    transfers = []
    class Recording:
        def __init__(self, connection):
            self.db = connection
        def execute(self, query, parameters):
            rows = self.db.execute(query, parameters).fetchall()
            transfers.append(sum(len(row[-1]) for row in rows))
            return type('Rows', (), {'fetchall': lambda _: rows})()
    with store.transaction() as db:
        metadata = db.execute("SELECT path,sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s AND path LIKE 'db/bulk-%%' ORDER BY path", (store.scope(),)).fetchall()
        assert store.read_images(Recording(db), metadata) == images
    assert len(transfers) >= 5
    assert max(transfers) <= 1024*1024
    large_path = 'db/bulk-3.db'
    with store.transaction() as db:
        db.execute('INSERT INTO public.cloudtix_sqlite_pages(scope,path,page,payload) VALUES(%s,%s,%s,%s)',
                   (store.scope(), large_path, len(images[large_path])//store.PAGE_BYTES+5, b'extra'))
    with store.transaction() as db, pytest.raises(RuntimeError, match='pages'):
        store.read_images(db, [row for row in metadata if row[0] == large_path])


def test_custom_routing_keeps_heartbeats_alive_when_all_postgres_connections_are_busy(pg, tmp_path, monkeypatch):
    import time
    from utils import custom_bots
    imported(pg, tmp_path)
    monkeypatch.setattr(custom_bots, 'DB', str(pg / 'db/custom_bots.db'))
    monkeypatch.setattr(custom_bots, 'WORKER', False)
    custom_bots.initialize_assignments()
    with custom_bots.connection() as db:
        db.execute("INSERT INTO custom_bots(guild_id,user_id,granted_by,active_bot_id,lease_until,runtime_id) VALUES('99','1','1','200',?,'worker')", (time.time()+60,))
    custom_bots.initialize_assignments()
    pool = store.pool()
    held = [pool.getconn() for _ in range(pool.max_size)]
    # Even an exclusive snapshot/backup gate must not hide ordinary guilds.
    held[0].execute('SELECT pg_advisory_xact_lock(730196285)')
    custom_bots._cached_until = 0
    async def exercise():
        ticks = []
        refresh = asyncio.create_task(custom_bots.refresh_assignments())
        try:
            started = time.monotonic()
            while time.monotonic()-started < 1.2:
                for _ in range(100):
                    custom_bots.owns(42, 100)
                ticks.append(time.monotonic())
                await asyncio.sleep(.005)
            assert pool.get_stats().get('requests_waiting', 0) == 0
            assert len(ticks) > 50
            assert max(b-a for a,b in zip(ticks,ticks[1:])) < .15
            assert custom_bots.owns(42, 100), 'Busy image writers must not disable main-bot guilds'
            assert not custom_bots.owns(99, 100), 'Custom-bot ownership must remain enforced'
            assert time.monotonic() - custom_bots._cached_at < .5
            for db in held:
                db.rollback()
                pool.putconn(db)
            held.clear()
            await asyncio.wait_for(asyncio.wrap_future(custom_bots._refresh), 3)
            assert custom_bots.owns(42, 100)
        finally:
            refresh.cancel()
            await asyncio.gather(refresh, return_exceptions=True)
    try:
        asyncio.run(exercise())
    finally:
        for db in held:
            db.rollback()
            pool.putconn(db)
        pending = custom_bots._refresh
        if pending:
            pending.result(timeout=5)
        custom_bots.invalidate()


def test_custom_bot_schema_runs_once_and_each_operation_uses_one_remote_lease(pg, tmp_path, monkeypatch):
    from utils import custom_bots
    imported(pg, tmp_path)
    monkeypatch.setattr(custom_bots, 'DB', str(pg / 'db/custom_bots.db'))
    initialize = custom_bots._initialize
    schemas = []
    def record_schema(db):
        schemas.append(True)
        initialize(db)
    monkeypatch.setattr(custom_bots, '_initialize', record_schema)
    with custom_bots.connection() as db:
        db.execute("INSERT INTO custom_bots(guild_id,user_id,granted_by) VALUES('42','123','456')")
    before = store.pool().get_stats()['requests_num']
    assert custom_bots.get(42)['status'] == 'main'
    assert len(custom_bots.rows()) == 1
    custom_bots.set_runtime(42, active='200', lease=9_999_999_999, status='active')
    assert custom_bots.get(42)['active_bot_id'] == '200'
    assert schemas == [True]
    assert store.pool().get_stats()['requests_num'] - before == 4


def test_privacy_background_workers_keep_request_and_notification_claims_atomic(pg, tmp_path, monkeypatch):
    import time
    from utils import privacy_erasure
    path, _ = imported(pg, tmp_path)
    monkeypatch.setattr(privacy_erasure, 'DB_PATH', str(pg / 'db/privacy_erasure.db'))
    with ThreadPoolExecutor(max_workers=4) as executor:
        rows = list(executor.map(lambda _: privacy_erasure.create_request('123', 'local test'), range(8)))
    assert len({row['id'] for row in rows}) == 1
    with sqlite3.connect(privacy_erasure.DB_PATH) as db:
        db.execute('UPDATE erasure_requests SET undo_until=?', (int(time.time())-1,))
    with ThreadPoolExecutor(max_workers=2) as executor:
        claims = list(executor.map(lambda _: privacy_erasure.pending_notifications(), range(2)))
    assert sum(len(items) for items in claims) == 1
    privacy_erasure.finish_notification(rows[0]['id'], True)
    assert privacy_erasure.pending_notifications() == []
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'


def test_same_image_waiters_do_not_exhaust_pool_needed_by_transaction_owner(pg, tmp_path):
    import threading
    import time
    path, _ = imported(pg, tmp_path)
    owner = sqlite3.connect(path)
    owner.execute("UPDATE people SET name='committed-after-wait'")
    started = [threading.Event() for _ in range(3)]
    def read(index):
        with sqlite3.connect(path) as db:
            started[index].set()
            # Explicit transactions still serialize with the owner. Independent
            # SELECT snapshots are covered by the separate v10 regressions.
            db.execute('BEGIN')
            return db.execute('SELECT name FROM people').fetchone()[0]
    before = store.pool().get_stats()['requests_num']
    with ThreadPoolExecutor(max_workers=3) as executor:
        pending = [executor.submit(read, i) for i in range(3)]
        try:
            assert all(event.wait(1) for event in started)
            time.sleep(.1)
            assert store.pool().get_stats()['requests_num'] == before
            with sqlite3.connect(pg / 'db/other.db') as other:
                other.execute('CREATE TABLE values_kept(value TEXT)')
                other.execute("INSERT INTO values_kept VALUES('durable')")
            owner.commit()
            assert [item.result(timeout=3) for item in pending] == ['committed-after-wait']*3
        finally:
            owner.close()


def test_routing_snapshot_ignores_uncommitted_writer_and_rejects_corruption(pg, tmp_path, monkeypatch):
    import time
    from utils import custom_bots
    imported(pg, tmp_path)
    monkeypatch.setattr(custom_bots, 'DB', str(pg / 'db/custom_bots.db'))
    monkeypatch.setattr(custom_bots, 'WORKER', False)
    custom_bots.initialize_assignments()
    with custom_bots.connection() as db:
        db.execute("INSERT INTO custom_bots(guild_id,user_id,granted_by,active_bot_id,lease_until,runtime_id) VALUES('42','1','1','200',?,'worker')", (time.time()+60,))
    custom_bots.initialize_assignments()
    with sqlite3.connect(custom_bots.DB) as writer:
        writer.execute("UPDATE custom_bots SET active_bot_id='switching' WHERE guild_id='42'")
        custom_bots._read_assignments(custom_bots._cache_generation)
        assert custom_bots._cached['42'][0] == '200'
        writer.rollback()
    with store.transaction() as db:
        db.execute("UPDATE public.cloudtix_sqlite_images SET sha256=%s WHERE scope=%s AND path='db/custom_bots.db'", ('0'*64, store.scope()))
    custom_bots._cached_at = time.monotonic()-2
    custom_bots._read_assignments(custom_bots._cache_generation)
    with pytest.raises(RuntimeError, match='assignment is temporarily unavailable'):
        asyncio.run(custom_bots.owns_async(43, 100))
    custom_bots.invalidate()


def test_ticket_dashboard_reads_many_panels_in_one_lease_under_network_latency(pg, tmp_path, monkeypatch):
    import time
    from api import ticket_panels
    from api.routes import tickets
    from api.db_manager import DatabaseManager
    from integration_tests.latency_proxy import delayed_postgres
    imported(pg, tmp_path)
    monkeypatch.setattr(tickets, 'DB', str(pg / 'db/ticket.db'))
    monkeypatch.setattr(tickets, 'db_manager', DatabaseManager())
    # This test exercises storage. Premium authorization is covered separately.
    monkeypatch.setattr(tickets.feature_gates, 'has_premium_access', lambda *args, **kwargs: False)
    async def seed():
        db = await tickets._db()
        await db.execute('BEGIN')
        await db.executemany("INSERT INTO ticket_panels(panel_id,guild_id,name) VALUES(?,42,?)", [(i, f'Panel {i}') for i in range(1, 9)])
        await db.executemany("INSERT INTO ticket_categories(category_id,guild_id,panel_id,name) VALUES(?,42,?,?)", [(i, (i-1)//8+1, f'Category {i}') for i in range(1, 65)])
        await db.execute("INSERT INTO ticket_preferences VALUES(42,'category',1,?)", (json.dumps({'active': False}),))
        await db.execute("INSERT INTO open_tickets(channel_id,guild_id,category_db_id) VALUES(99,42,1)")
        await db.commit()
    asyncio.run(seed())
    with delayed_postgres(os.environ['AIVEN_DATABASE_URL'], .05) as address:
        store.shutdown()
        monkeypatch.setenv('AIVEN_DATABASE_URL', address)
        async def exercise():
            await tickets.get_panels(42)  # Establish TLS and warm the image cache.
            before = store.pool().get_stats()['requests_num']
            started = time.monotonic()
            results = await asyncio.gather(*(tickets.get_panels(42) for _ in range(4)))
            elapsed = time.monotonic()-started
            assert elapsed < 1, f'Four complete panel responses took {elapsed:.3f}s'
            assert store.pool().get_stats()['requests_num']-before == 4
            for result in results:
                assert len(result['panels']) == 8
                assert sum(len(panel['categories']) for panel in result['panels']) == 64
                assert result['panels'][0]['categories'][0]['settings']['active'] is False
                assert result['panels'][0]['categories'][0]['open_tickets'] == 1
                assert result['open_tickets'] == 1
            print(f'TICKET_DASHBOARD_LATENCY {elapsed:.3f}s for four requests / 64 categories / 50ms PostgreSQL latency')
            await tickets.db_manager.close_all()
        asyncio.run(exercise())
        store.shutdown()


def test_ticket_v2_permission_snapshot_uses_one_remote_lease_and_audit_is_readonly(pg, tmp_path, monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    import discord
    imported(pg, tmp_path)
    from cogs.commands.ticket import TicketDatabase, TicketCog, TicketActionsView
    from cogs.commands import ticket_workflow
    from utils.panels import from_embed
    from utils.system_self_test import storage_audit
    db = TicketDatabase(str(pg/'db/ticket.db'))
    db.execute('CREATE TABLE ticket_panels(panel_id INTEGER PRIMARY KEY,guild_id INTEGER,staff_roles TEXT)')
    db.execute("INSERT INTO guild_configs(guild_id,staff_roles) VALUES(42,'12')")
    db.execute("INSERT INTO ticket_categories(category_id,guild_id,name) VALUES(1,42,'Support')")
    db.execute("INSERT INTO open_tickets(channel_id,guild_id,creator_id,category_db_id,created_at) VALUES(123,42,99,1,'2026-10-18')")
    cog = TicketCog.__new__(TicketCog)
    cog.db = db
    done = False
    async def defer(**kwargs):
        nonlocal done
        done = True
    inter = SimpleNamespace(guild_id=42, channel_id=123, guild=SimpleNamespace(id=42), channel=SimpleNamespace(id=123),
        user=SimpleNamespace(id=77,guild_permissions=SimpleNamespace(administrator=False),roles=[SimpleNamespace(id=12)]),
        extras={}, data={'custom_id':'t_claim','component_type':2}, response=SimpleNamespace(is_done=lambda:done,defer=defer),
        followup=SimpleNamespace(send=AsyncMock()))
    monkeypatch.setattr(ticket_workflow,'claim',AsyncMock(return_value=True))
    async def exercise():
        panel = from_embed(discord.Embed(title='Ticket'), TicketActionsView(cog,123,1))
        button = next(item for item in panel.walk_children() if getattr(item,'custom_id',None)=='t_claim')
        panel.on_error = AsyncMock()
        before = store.pool().get_stats()['requests_num']
        await panel._scheduled_task(button,inter)
        panel.on_error.assert_not_awaited()
        ticket_workflow.claim.assert_awaited_once()
        assert store.pool().get_stats()['requests_num']-before == 1
    try:
        asyncio.run(exercise())
        with store.transaction() as remote:
            before = remote.execute('SELECT path,revision,sha256 FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY path',(store.scope(),)).fetchall()
        read_images = store.read_images
        read_batches = []
        def one_at_a_time(remote, metadata):
            read_batches.append(len(metadata))
            return read_images(remote, metadata)
        monkeypatch.setattr(store, 'read_images', one_at_a_time)
        report = storage_audit(42)
        assert all(row['status']=='pass' for row in report['databases'])
        assert read_batches and set(read_batches) == {1}
        assert any(row['table']=='open_tickets' for row in report['stored_panels'])
        with store.transaction() as remote:
            after = remote.execute('SELECT path,revision,sha256 FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY path',(store.scope(),)).fetchall()
        assert before == after
    finally:
        db.close()


def test_storage_v10_reads_answer_while_all_writer_slots_are_held(pg, tmp_path):
    import time
    path, _ = imported(pg, tmp_path)
    pool = store.pool()
    held = [pool.getconn() for _ in range(pool.max_size)]
    try:
        began = time.perf_counter()
        with sqlite3.connect(path) as db:
            assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'
        elapsed = time.perf_counter() - began
        assert elapsed < 2, elapsed
        assert store._read_pool is not None
        assert pool.max_size + store._read_pool.max_size + store.routing_pool().max_size == 5
        print('STORAGE_SPEED '+json.dumps({'scenario':'all_general_slots_held','read_seconds':elapsed,'max_connections':5}))
    finally:
        for db in held:pool.putconn(db)


def test_storage_v10_committed_snapshot_does_not_wait_for_writer_and_refreshes(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    writer = sqlite3.connect(path)
    reader = sqlite3.connect(path)
    try:
        writer.execute("UPDATE people SET name='freshly-committed'")
        # No stale TTL and no dirty read: pending writes are invisible.
        assert reader.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'
        writer.commit()
        assert reader.execute('SELECT name FROM people').fetchone()[0] == 'freshly-committed'
        assert not reader.in_transaction and reader._postgres is None
        reader.execute("UPDATE people SET name='writer-after-reader'")
        reader.commit()
        assert writer.execute('SELECT name FROM people').fetchone()[0] == 'writer-after-reader'
    finally:writer.close();reader.close()


def test_storage_v10_frees_postgres_before_slow_local_cache_write(pg, tmp_path, monkeypatch):
    import threading
    import time
    path, _ = imported(pg, tmp_path)
    entered, release = threading.Event(), threading.Event()
    materialize = runtime.materialize_database
    def slow_cache(*args):
        entered.set()
        assert release.wait(5)
        return materialize(*args)
    monkeypatch.setattr(runtime, 'materialize_database', slow_cache)
    def update():
        with sqlite3.connect(path) as db:db.execute("UPDATE people SET name='durable-before-cache'")
    with ThreadPoolExecutor(max_workers=1) as worker:
        task = worker.submit(update)
        held = []
        try:
            assert entered.wait(2)
            pool = store.pool()
            held = [pool.getconn(timeout=.5) for _ in range(pool.max_size)]
            with sqlite3.connect(path) as reader:
                assert reader.execute('SELECT name FROM people').fetchone()[0] == 'durable-before-cache'
        finally:
            release.set()
            for db in held:pool.putconn(db)
            task.result(timeout=3)


def test_storage_v10_parallel_auth_checks_keep_event_loop_responsive(pg, tmp_path, monkeypatch):
    import time
    from utils import user_lookup
    imported(pg, tmp_path)
    monkeypatch.setattr(user_lookup, 'LOOKUP_DB', str(pg/'db/lookup-v10.db'))
    monkeypatch.setattr(user_lookup, '_schema_key', None)
    assert asyncio.run(user_lookup.get_ban('123')) is None
    held = [store.pool().getconn() for _ in range(store.pool().max_size)]
    async def exercise():
        times, gaps = [], []
        stop = asyncio.Event()
        async def heartbeat():
            while not stop.is_set():gaps.append(time.perf_counter());await asyncio.sleep(.005)
        async def read(index):
            began=time.perf_counter();value=await user_lookup.get_ban(str(index));times.append(time.perf_counter()-began);return value
        pulse=asyncio.create_task(heartbeat())
        began=time.perf_counter()
        try:
            values=await asyncio.wait_for(asyncio.gather(*(read(i) for i in range(40))),5)
            assert values == [None]*40
        finally:
            stop.set();await pulse
        elapsed=time.perf_counter()-began
        maximum=max((b-a for a,b in zip(gaps,gaps[1:])),default=0)
        assert maximum < .25, maximum
        print('STORAGE_SPEED '+json.dumps({'scenario':'40_parallel_auth_reads_writers_held','seconds':elapsed,'p95_seconds':sorted(times)[37],'max_loop_gap_seconds':maximum}))
    try:asyncio.run(exercise())
    finally:
        for db in held:store.pool().putconn(db)


def test_storage_v10_read_error_and_corruption_return_pool_leases(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        with pytest.raises(sqlite3.OperationalError):db.execute('SELECT missing_column FROM people')
        assert db._postgres is None and not db.in_transaction
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'
    runtime.release_image_cache()
    with store.transaction() as db:db.execute('UPDATE public.cloudtix_sqlite_pages SET payload=%s WHERE scope=%s AND page=0',(b'corrupt',store.scope()))
    with sqlite3.connect(path) as db:
        with pytest.raises(sqlite3.DatabaseError):db.execute('SELECT name FROM people')
        assert db._postgres is None


def test_storage_v10_select_function_cannot_make_cache_only_writes(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    with sqlite3.connect(path) as db:
        def forbidden():
            # A SELECT callback must never turn a snapshot into an unpersisted write.
            runtime.sqlite3.Connection.execute(db,"UPDATE people SET name='not-durable'")
            return 1
        db.create_function('attempt_write',0,forbidden)
        with pytest.raises(sqlite3.OperationalError):db.execute('SELECT attempt_write()')
        assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'


def test_storage_v10_snapshot_restores_missing_reference_without_remote_write(pg, tmp_path):
    path, _ = imported(pg, tmp_path)
    path.unlink()
    with store.transaction() as db:before=db.execute('SELECT revision,sha256 FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=%s',(store.scope(),'db/people.db')).fetchone()
    with sqlite3.connect(path) as db:assert db.execute('SELECT name FROM people').fetchone()[0] == 'Cloudy'
    assert path.read_bytes().startswith(b'CLOUDTIX_POSTGRESQL_REFERENCE_V1\n')
    with store.transaction() as db:assert db.execute('SELECT revision,sha256 FROM public.cloudtix_sqlite_images WHERE scope=%s AND path=%s',(store.scope(),'db/people.db')).fetchone() == before
