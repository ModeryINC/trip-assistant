import math
import time
from collections import defaultdict, deque


class LoginRateLimiter:
    """Failed logins per key in a sliding window. In memory: the API runs as one instance."""

    def __init__(self, max_failures: int = 5, window_seconds: float = 15 * 60) -> None:
        self.max_failures = max_failures
        self.window = window_seconds
        self._failures: defaultdict[str, deque[float]] = defaultdict(deque)

    def retry_after(self, key: str, now: float | None = None) -> int:
        """Seconds until the key may try again; 0 when it is not blocked."""
        now = time.monotonic() if now is None else now
        failures = self._failures[key]
        while failures and now - failures[0] >= self.window:
            failures.popleft()
        if len(failures) < self.max_failures:
            return 0
        return max(1, math.ceil(failures[0] + self.window - now))

    def fail(self, key: str, now: float | None = None) -> None:
        self._failures[key].append(time.monotonic() if now is None else now)

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)
