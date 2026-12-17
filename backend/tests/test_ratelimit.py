from app.ratelimit import LoginRateLimiter


def test_five_failures_block_the_address_for_the_window() -> None:
    limiter = LoginRateLimiter(max_failures=5, window_seconds=900)
    for second in range(5):
        assert limiter.retry_after("ala@example.com", now=second) == 0
        limiter.fail("ala@example.com", now=second)

    assert limiter.retry_after("ala@example.com", now=10) == 890
    assert limiter.retry_after("ola@example.com", now=10) == 0
    assert limiter.retry_after("ala@example.com", now=900) == 0  # the first one expired


def test_asking_about_an_address_stores_nothing() -> None:
    limiter = LoginRateLimiter()
    for n in range(1000):
        limiter.retry_after(f"nobody{n}@example.com", now=0)
    assert len(limiter) == 0


def test_expired_failures_are_forgotten_and_the_number_of_addresses_is_capped() -> None:
    limiter = LoginRateLimiter(window_seconds=900, max_keys=3)
    limiter.fail("a@example.com", now=0)
    assert limiter.retry_after("a@example.com", now=900) == 0
    assert len(limiter) == 0

    for n in range(5):
        limiter.fail(f"{n}@example.com", now=1000 + n)
    assert len(limiter) == 3  # the oldest went first
    limiter.fail("4@example.com", now=1010)
    assert len(limiter) == 3


def test_a_successful_login_clears_the_address() -> None:
    limiter = LoginRateLimiter()
    limiter.fail("ala@example.com", now=0)
    limiter.reset("ala@example.com")
    assert len(limiter) == 0
