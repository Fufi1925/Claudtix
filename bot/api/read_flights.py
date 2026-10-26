"""Coalesce overlapping reads without caching completed security decisions."""
from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Hashable
from typing import TypeVar
from weakref import WeakKeyDictionary

T = TypeVar('T')


class ReadFlights:
    def __init__(self):
        # API and Discord have separate loops. Never await a foreign loop's task.
        self._loops = WeakKeyDictionary()

    async def run(self, key: Hashable, read: Callable[[], Awaitable[T]]) -> T:
        loop = asyncio.get_running_loop()
        pending = self._loops.setdefault(loop, {})
        task = pending.get(key)
        if task is None:
            async def execute():
                try:
                    return await read()
                finally:
                    pending.pop(key, None)
            task = loop.create_task(execute())
            pending[key] = task
            # A disconnected HTTP caller must not cancel everyone else's read;
            # retrieve orphaned exceptions if every waiting caller disconnects.
            task.add_done_callback(lambda done: None if done.cancelled() else done.exception())
        return await asyncio.shield(task)
