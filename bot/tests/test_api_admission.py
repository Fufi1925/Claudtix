"""Admitting a request needs no database write; changes stay protected."""
import asyncio
import os
import sqlite3
import time

import pytest

from api import rate_limits, trusted_actor
from utils import firewall as fw
from utils import io_threads


class Request:
    def __init__(self, path, method="POST", service="oauth"):
        self.method, self.headers, self.query_params = method, {}, {}
        self.url = type("Url", (), {"path": path})()
        self.state = type("State", (), {"trusted_actor": {"service": service, "actor": "service", "jti": "a", "exp": time.time() + 30}})()


def test_only_the_firewall_question_skips_the_one_time_record(monkeypatch):
    used = []
    monkeypatch.setattr(trusted_actor, "consume", lambda claim: used.append(claim) or True)
    trusted_actor.authorize_sensitive(Request("/api/v1/firewall/check"))
    assert not used
    trusted_actor.authorize_sensitive(Request("/api/v1/access/logins"))
    trusted_actor.authorize_sensitive(Request("/api/v1/firewall/check", service="bff"))
    assert len(used) == 2


def test_reads_are_limited_per_route_and_address_without_storage(monkeypatch):
    monkeypatch.setattr(rate_limits, "_reads", {})
    monkeypatch.setattr(sqlite3, "connect", lambda *a, **k: pytest.fail("no storage for reads"))
    now = 600_000.0
    results = [rate_limits.take_read("1.1.1.1", "7", "GET", f"/guilds/{i}", 5, now) for i in range(6)]
    assert results[:5] == [0] * 5 and results[5] > 0
    assert rate_limits.take_read("1.1.1.1", "7", "GET", "/other", 5, now) == 0
    assert rate_limits.take_read("1.1.1.1", "7", "GET", "/guilds/1", 5, now + 60) == 0
    monkeypatch.setattr(rate_limits, "MAX_BUCKETS", 2)
    assert rate_limits.take_read("2.2.2.2", "7", "GET", "/x", 5, now + 60) > 0


@pytest.fixture
def rules(tmp_path, monkeypatch):
    monkeypatch.setattr(fw, "DB_PATH", str(tmp_path / "firewall.db"))
    monkeypatch.setattr(fw, "_policy", None)
    fw.ensure()


def test_reusable_answers_exclude_path_rules_and_emergency_mode(rules):
    assert fw.reusable()
    rule = fw.add_rule("path", "/secret")
    assert not fw.reusable()
    fw.delete_rule(rule["id"])
    fw.set_timed_emergency(15)
    assert not fw.reusable()


def test_quiet_rules_live_longer_but_never_past_a_change(rules, monkeypatch):
    from database import runtime
    reads, original = [], fw._evaluation_snapshot

    def counted():
        reads.append(1)
        return original()
    monkeypatch.setattr(fw, "_evaluation_snapshot", counted)
    monkeypatch.setattr(runtime, "enabled", lambda: False)
    start = time.monotonic()
    clock = [start + 100]
    monkeypatch.setattr(fw.time, "monotonic", lambda: clock[0])
    key = fw._policy_key()
    fw._policy = (key, clock[0], {}, [])
    monkeypatch.setattr(fw, "_policy_changed_at", start)
    clock[0] += 20
    assert fw._cached_policy(key) is not None
    clock[0] += 20
    assert fw._cached_policy(key) is None
    fw._policy = (key, clock[0], {}, [])
    monkeypatch.setattr(fw, "_policy_changed_at", clock[0] - 1)
    clock[0] += 5
    assert fw._cached_policy(key) is None
    fw._policy = (key, clock[0], {}, [])
    fw._connect().close()
    assert fw._policy is None


def test_waiting_reads_do_not_block_other_work_on_one_core(monkeypatch):
    monkeypatch.setattr(os, "cpu_count", lambda: 1)

    async def run():
        io_threads.install("test-io")
        slow = [asyncio.create_task(asyncio.to_thread(time.sleep, .6)) for _ in range(12)]
        await asyncio.sleep(.05)
        started = time.perf_counter()
        await asyncio.to_thread(lambda: None)
        waited = time.perf_counter() - started
        await asyncio.gather(*slow)
        return waited
    assert asyncio.run(run()) < .3
