"""Slow down password guessing: throttle failed password checks per (account, client).

After ``FREE_ATTEMPTS`` consecutive failures for the same email from the same client address,
further attempts from that client are refused with 429 for an exponentially growing delay
(1 s, 2 s, 4 s, ... up to ``MAX_DELAY_SECONDS``). The check happens before bcrypt runs, so
throttled requests are cheap. Other clients are not affected, so an attacker cannot lock the
real owner (e.g. the admin) out of their account.

The state lives in memory, per worker process: it is a speed bump, not an exact counter. nginx
additionally rate-limits ``/api/v1/auth/`` per client IP (see docker/nginx/nginx.conf).
"""

import math
import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass

from fastapi import HTTPException, status

FREE_ATTEMPTS = 5
BASE_DELAY_SECONDS = 1.0
MAX_DELAY_SECONDS = 300.0
FORGET_AFTER_SECONDS = 3600.0
MAX_TRACKED_KEYS = 10_000

ThrottleKey = tuple[str, str]  # (normalized email, client address)


@dataclass(slots=True)
class _Failures:
    count: int
    last_failure: float
    blocked_until: float


class LoginThrottle:
    def __init__(
        self,
        *,
        free_attempts: int = FREE_ATTEMPTS,
        base_delay: float = BASE_DELAY_SECONDS,
        max_delay: float = MAX_DELAY_SECONDS,
        forget_after: float = FORGET_AFTER_SECONDS,
        max_keys: int = MAX_TRACKED_KEYS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._free_attempts = free_attempts
        self._base_delay = base_delay
        self._max_delay = max_delay
        self._forget_after = forget_after
        self._max_keys = max_keys
        self._clock = clock
        self._lock = threading.Lock()
        self._entries: OrderedDict[ThrottleKey, _Failures] = OrderedDict()

    def retry_after(self, key: ThrottleKey) -> float:
        """Seconds the client has to wait before the next attempt (0 = allowed now)."""
        now = self._clock()
        with self._lock:
            entry = self._entries.get(key)
            if entry is None:
                return 0.0
            if now - entry.last_failure > self._forget_after:
                del self._entries[key]
                return 0.0
            return max(0.0, entry.blocked_until - now)

    def check(self, key: ThrottleKey) -> None:
        """Raise 429 (with Retry-After) if the client must wait before trying again."""
        wait = self.retry_after(key)
        if wait > 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed attempts, please try again later",
                headers={"Retry-After": str(math.ceil(wait))},
            )

    def failure(self, key: ThrottleKey) -> None:
        now = self._clock()
        with self._lock:
            entry = self._entries.pop(key, None)
            if entry is None or now - entry.last_failure > self._forget_after:
                entry = _Failures(count=0, last_failure=now, blocked_until=now)
            entry.count += 1
            entry.last_failure = now
            excess = entry.count - self._free_attempts
            if excess >= 0:
                delay = min(self._max_delay, self._base_delay * 2 ** min(excess, 30))
                entry.blocked_until = now + delay
            self._entries[key] = entry  # most recently used last
            while len(self._entries) > self._max_keys:
                self._entries.popitem(last=False)

    def success(self, key: ThrottleKey) -> None:
        with self._lock:
            self._entries.pop(key, None)

    def forget_account(self, account: str) -> None:
        """Drop the failures recorded for ``account`` from every client (e.g. after a reset)."""
        with self._lock:
            for key in [key for key in self._entries if key[0] == account]:
                del self._entries[key]

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()


login_throttle = LoginThrottle()
