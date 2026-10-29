"""Keep routine successes quiet; retain errors and bounded slow-route warnings."""
import json
import re
import threading
import time
from collections import OrderedDict


class RequestLogPolicy:
    def __init__(self):
        self._slow = OrderedDict()
        self._errors = OrderedDict()
        self._lock = threading.Lock()

    def emit(self, logger, method, path, status, duration_ms):
        if status < 400 and duration_ms < 1000:
            return
        data = {'timestamp': time.strftime('%Y-%m-%d %H:%M:%S'), 'method': method,
                'path': path, 'status_code': status, 'duration_ms': round(duration_ms, 2)}
        if status >= 400:
            # Keep the first authentication/limit failure and its repeated
            # count; never suppress programming/server failures or new statuses.
            if status in (401, 403, 409, 429):
                route = re.sub(r'(?<=/)[0-9]+(?=/|$)', '{id}', path)
                key = (method, route, status)
                now = time.monotonic()
                with self._lock:
                    previous = self._errors.get(key)
                    if previous and now < previous[0]:
                        self._errors[key] = (previous[0], previous[1] + 1)
                        return
                    data['similar_http_errors_suppressed'] = previous[1] if previous else 0
                    data['route'] = route
                    self._errors[key] = (now + 30, 0)
                    self._errors.move_to_end(key)
                    while len(self._errors) > 256:
                        self._errors.popitem(last=False)
            logger.warning(json.dumps(data))
            return
        route = re.sub(r'(?<=/)[0-9]+(?=/|$)', '{id}', path)
        key = (method, route)
        now = time.monotonic()
        with self._lock:
            previous = self._slow.get(key)
            if previous and now < previous[0]:
                self._slow[key] = (previous[0], previous[1] + 1)
                return
            data['similar_slow_requests_suppressed'] = previous[1] if previous else 0
            data['route'] = route
            self._slow[key] = (now + 30, 0)
            self._slow.move_to_end(key)
            while len(self._slow) > 256:
                self._slow.popitem(last=False)
        logger.warning(json.dumps(data))
