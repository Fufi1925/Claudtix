import asyncio
import sqlite3
from types import SimpleNamespace
from unittest.mock import AsyncMock

from api.routes import admin
from utils import dashboard_reads


def test_overview_history_and_privacy(tmp_path, monkeypatch):
    path = str(tmp_path / "admin.db")
    now = 1800000000
    monkeypatch.setattr(admin, "CONFIG_DB", path)
    monkeypatch.setattr(admin, "init_db", AsyncMock())
    monkeypatch.setattr(admin, "time", SimpleNamespace(time=lambda: now))
    monkeypatch.setattr(dashboard_reads, "admin_counts", lambda *_: dict(
        premium_active=3, firewall_blocks=7, premium_new=1, ideas_new=0,
        applications_new=0, premium_pending=1, ideas_open=0, applications_open=0,
    ))
    bot = SimpleNamespace(guilds=[SimpleNamespace(member_count=42)],
                          latency=0.042, is_ready=lambda: True)
    first = asyncio.run(admin.get_admin_overview(bot))
    assert first["recent"] == []
    assert first["history"][0]["premium"] == 3
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE admin_audit_log (created_at INTEGER, action TEXT)")
        db.execute("INSERT INTO admin_audit_log VALUES (?, 'premium_secret')", (now,))
    bot.guilds[0].member_count = 40
    now += 3600
    for _ in range(2):
        result = asyncio.run(admin.get_admin_overview(bot))
        assert result["net"]["users"] == -2
        assert [p["users"] for p in result["history"]] == [42, 40]
        assert result["recent"] == [{"at": now - 3600, "category": "Premium"}]
    now += 32 * 86400
    assert len(asyncio.run(admin.get_admin_overview(bot))["history"]) == 1
