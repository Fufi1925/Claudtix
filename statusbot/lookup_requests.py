"""Short-lived, single-use proof of a Discord user's lookup request.

The website consumes it over the existing authenticated HTTPS connection to
this status host. No main-bot API key or new shared secret belongs here.
"""
from __future__ import annotations

import re
import secrets
import time


class LookupRequests:
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.pending = {}
        self.recent = {}

    def prune(self):
        now = self.clock()
        self.pending = {key: value for key, value in self.pending.items() if value[0] > now}
        self.recent = {key: until for key, until in self.recent.items() if until > now}

    def issue(self, guild_id: int, actor_id: int) -> str:
        if any(type(value) is not int or not 0 < value < 2**64 for value in (guild_id, actor_id)):
            raise ValueError("Invalid Discord ID")
        self.prune()
        if actor_id in self.recent:
            raise RuntimeError("Please wait a few seconds before looking up another server.")
        if len(self.pending) >= 128 or len(self.recent) >= 128:
            raise RuntimeError("The lookup service is busy. Please try again shortly.")
        token = secrets.token_hex(32)
        self.pending[token] = (self.clock() + 30, {"guild_id": str(guild_id), "actor_id": str(actor_id)})
        self.recent[actor_id] = self.clock() + 5
        return token

    def consume(self, token: str) -> dict | None:
        self.prune()
        if not re.fullmatch(r"[a-f0-9]{64}", token):
            return None
        request = self.pending.pop(token, None)
        return request[1] if request else None

    def discard(self, token: str):
        self.pending.pop(token, None)
