"""A small in-memory sliding-window rate limiter (per key).

Like the login throttle it lives in the memory of each worker process: it is a speed bump
against abuse (mass password-reset requests), not an exact counter. nginx additionally
rate-limits ``/api/v1/auth/`` per client IP.
"""

import math
import threading
import time
from collections import OrderedDict, deque
from collections.abc import Callable

from fastapi import HTTPException, status

MAX_TRACKED_KEYS = 10_000


class RateLimiter:
    """At most ``max_requests`` per ``window_seconds`` for every key."""

    def __init__(
        self,
        *,
        max_requests: int,
        window_seconds: float,
        max_keys: int = MAX_TRACKED_KEYS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._max_requests = max_requests
        self._window = window_seconds
        self._max_keys = max_keys
        self._clock = clock
        self._lock = threading.Lock()
        self._hits: OrderedDict[str, deque[float]] = OrderedDict()

    def retry_after(self, key: str) -> float:
        """Seconds until ``key`` may make another request (0 = allowed now)."""
        now = self._clock()
        with self._lock:
            hits = self._prune(key, now)
            if hits is None or len(hits) < self._max_requests:
                return 0.0
            return max(0.0, hits[0] + self._window - now)

    def hit(self, key: str) -> None:
        """Count a request for ``key``; raise 429 (with Retry-After) if it is over the limit.

        Refused requests are not counted, so a client that waits for Retry-After gets through.
        """
        now = self._clock()
        with self._lock:
            hits = self._prune(key, now)
            if hits is None:
                hits = deque()
            if len(hits) >= self._max_requests:
                wait = hits[0] + self._window - now
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests, please try again later",
                    headers={"Retry-After": str(max(1, math.ceil(wait)))},
                )
            hits.append(now)
            self._hits[key] = hits
            self._hits.move_to_end(key)
            while len(self._hits) > self._max_keys:
                self._hits.popitem(last=False)

    def _prune(self, key: str, now: float) -> deque[float] | None:
        hits = self._hits.get(key)
        if hits is None:
            return None
        while hits and hits[0] <= now - self._window:
            hits.popleft()
        if not hits:
            del self._hits[key]
            return None
        return hits

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()
