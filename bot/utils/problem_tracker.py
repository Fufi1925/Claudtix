"""Bounded diagnostics for persistent faults; retry work normally after logging.

This stores no event payloads or exceptions. A changed fault is reported at
once, and recovery lets the same fault be reported again if it returns.
"""
from collections import OrderedDict
from threading import Lock


class ProblemTracker:
    def __init__(self, capacity=2048):
        if capacity < 1:
            raise ValueError("capacity must be positive")
        self.capacity = capacity
        self._states = OrderedDict()
        self._lock = Lock()

    def changed(self, key, state):
        with self._lock:
            changed = key not in self._states or self._states[key] != state
            self._states[key] = state
            self._states.move_to_end(key)
            while len(self._states) > self.capacity:
                self._states.popitem(last=False)
            return changed

    def recover(self, key):
        with self._lock:
            self._states.pop(key, None)
