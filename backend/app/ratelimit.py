import math
import time
from collections import deque

MAX_KEYS = 10_000  # e-mails tracked at once; past it the oldest go first


class LoginRateLimiter:
    """Failed logins per e-mail in a sliding window. In memory: the API runs as one instance.

    Per account, not per IP: the IP behind Render's proxy comes from a header a client can
    set, so keying on it would let guessing go on without limit. The price is that someone
    who fails five times for an address blocks it for the window (see docs/REVIEW.md, R8).
    """

    def __init__(
        self, max_failures: int = 5, window_seconds: float = 15 * 60, max_keys: int = MAX_KEYS
    ) -> None:
        self.max_failures = max_failures
        self.window = window_seconds
        self.max_keys = max_keys
        self._failures: dict[str, deque[float]] = {}

    def _recent(self, key: str, now: float) -> deque[float] | None:
        """The key's failures still inside the window; a key with none is forgotten."""
        failures = self._failures.get(key)
        if failures is None:
            return None
        while failures and now - failures[0] >= self.window:
            failures.popleft()
        if not failures:
            del self._failures[key]
            return None
        return failures

    def retry_after(self, key: str, now: float | None = None) -> int:
        """Seconds until the key may try again; 0 when it is not blocked."""
        now = time.monotonic() if now is None else now
        failures = self._recent(key, now)
        if failures is None or len(failures) < self.max_failures:
            return 0
        return max(1, math.ceil(failures[0] + self.window - now))

    def fail(self, key: str, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        failures = self._recent(key, now)
        if failures is None:
            if len(self._failures) >= self.max_keys:
                for old in list(self._failures):  # oldest first: drop what has expired
                    self._recent(old, now)
                while len(self._failures) >= self.max_keys:
                    del self._failures[next(iter(self._failures))]
            failures = self._failures[key] = deque()
        failures.append(now)

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)

    def __len__(self) -> int:
        return len(self._failures)
