"""Bounded diagnostic state; retries still run and new failures stay visible."""
from collections import OrderedDict
import time


class Faults:
    def __init__(self, limit=512):
        self.limit = limit
        self._entries = OrderedDict()

    def failed(self, key, signature, *, delay=0):
        previous = self._entries.get(key)
        self._entries[key] = (signature, time.monotonic()+delay)
        self._entries.move_to_end(key)
        while len(self._entries)>self.limit:
            self._entries.popitem(last=False)
        return previous is None or previous[0] != signature

    def ready(self, key):
        entry = self._entries.get(key)
        return entry is None or entry[1] <= time.monotonic()

    def success(self, key):
        self._entries.pop(key, None)

    def clear(self):
        self._entries.clear()
