"""Rules are shared briefly, never past a change, an expiry or a failed read."""
import sqlite3
import threading
import time
from contextlib import contextmanager

import pytest

from database import runtime
from utils import firewall as fw


@pytest.fixture
def reads(tmp_path, monkeypatch):
    monkeypatch.setattr(fw, "DB_PATH", str(tmp_path / "firewall.db"))
    monkeypatch.setattr(fw, "_policy", None)
    fw.ensure()
    monkeypatch.setattr(runtime, "enabled", lambda: True)
    count = []

    @contextmanager
    def snapshot():
        count.append(1)
        time.sleep(0.05)
        db = sqlite3.connect(fw.DB_PATH)
        db.row_factory = sqlite3.Row
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(fw, "_evaluation_snapshot", snapshot)
    return count


def check(ip="203.0.113.5"):
    return fw.evaluate(ip, "GET", "/api/x")["allowed"]


def test_parallel_requests_share_one_read(reads):
    threads = [threading.Thread(target=check) for _ in range(12)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(reads) == 1


def test_new_block_applies_to_the_next_request(reads):
    assert check()
    rule = fw.add_rule("block", "203.0.113.5")
    assert not check()
    fw.delete_rule(rule["id"])
    assert check()


def test_expired_rule_stops_inside_the_cache_window(reads, monkeypatch):
    fw.add_rule("block", "203.0.113.5", expires_at=int(time.time()) + 100)
    monkeypatch.setattr(fw, "log_event", lambda *a, **k: 1)
    assert not check()
    before, now = len(reads), time.time()
    monkeypatch.setattr(fw.time, "time", lambda: now + 200)
    assert check() and len(reads) == before


def test_failed_read_never_falls_back_to_an_old_copy(reads, monkeypatch):
    assert check()
    monkeypatch.setattr(fw, "POLICY_TTL_SECONDS", 0)

    @contextmanager
    def broken():
        raise sqlite3.OperationalError("database is busy")
        yield

    monkeypatch.setattr(fw, "_evaluation_snapshot", broken)
    with pytest.raises(sqlite3.OperationalError):
        check()
