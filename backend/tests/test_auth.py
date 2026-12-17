import logging
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import utcnow
from app.security import create_access_token

PASSWORD = "mech-i-kompas-2026"
CSRF = {"X-Requested-With": "fetch"}


def register(client: TestClient, email: str = "Ala@Example.com") -> dict[str, object]:
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORD, "display_name": "Ala"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def use_refresh_cookie(client: TestClient, token: object) -> None:
    client.cookies.clear()
    client.cookies.set("ta_refresh", str(token), path="/api/auth")


def bearer(token: object) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_register_returns_access_token_user_and_httponly_refresh_cookie(
    client: TestClient,
) -> None:
    response = client.post(
        "/api/auth/register",
        json={"email": "Ala@Example.com", "password": PASSWORD, "display_name": "Ala"},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "ala@example.com"
    assert "password" not in response.text
    assert "password_hash" not in response.text
    cookie = response.headers["set-cookie"]
    assert "ta_refresh=" in cookie
    assert "HttpOnly" in cookie
    assert "Path=/api/auth" in cookie


def test_register_rejects_duplicate_email_case_insensitively(client: TestClient) -> None:
    register(client)
    response = client.post(
        "/api/auth/register",
        json={"email": "ala@example.com", "password": PASSWORD, "display_name": "Ala"},
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "email_taken"


def test_concurrent_duplicate_registration_is_a_conflict_not_a_server_error(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    register(client)

    # The second request passed the existence check before the first one committed.
    def never_taken(db: object, email: str) -> bool:
        return False

    monkeypatch.setattr("app.routers.auth._email_taken", never_taken)
    response = client.post(
        "/api/auth/register",
        json={"email": "ala@example.com", "password": "dlugie-haslo-1", "display_name": "B"},
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "email_taken"


def test_register_rejects_a_blank_name(client: TestClient) -> None:
    response = client.post(
        "/api/auth/register",
        json={"email": "b@example.com", "password": "dlugie-haslo-1", "display_name": "   "},
    )
    assert response.status_code == 422


def test_register_rejects_short_password(client: TestClient) -> None:
    response = client.post(
        "/api/auth/register",
        json={"email": "a@example.com", "password": "short", "display_name": "A"},
    )
    assert response.status_code == 422


def test_login_and_me(client: TestClient) -> None:
    register(client)
    client.cookies.clear()

    login = client.post("/api/auth/login", json={"email": "ala@example.com", "password": PASSWORD})
    assert login.status_code == 200
    me = client.get("/api/me", headers=bearer(login.json()["access_token"]))

    assert me.status_code == 200
    assert me.json()["display_name"] == "Ala"


@pytest.mark.parametrize("email", ["ala@example.com", "nobody@example.com"])
def test_wrong_credentials_get_one_generic_error(client: TestClient, email: str) -> None:
    register(client)
    response = client.post("/api/auth/login", json={"email": email, "password": "wrong-password"})

    assert response.status_code == 401
    assert response.json()["detail"] == "invalid_credentials"


def test_me_rejects_missing_forged_and_expired_tokens(
    client: TestClient, settings: Settings
) -> None:
    user_id = str(register(client)["user"]["id"])  # type: ignore[index]
    forged = Settings(
        _env_file=None,  # type: ignore[call-arg]
        database_url="sqlite://",
        jwt_secret="another-secret-" + "y" * 32,  # type: ignore[arg-type]
    )
    expired = create_access_token(user_id, settings, now=utcnow() - timedelta(hours=1))

    assert client.get("/api/me").status_code == 401
    assert (
        client.get("/api/me", headers=bearer(create_access_token(user_id, forged))).status_code
        == 401
    )
    assert client.get("/api/me", headers=bearer(expired)).status_code == 401


def test_refresh_rotates_and_reuse_revokes_the_whole_login(client: TestClient) -> None:
    register(client)
    first = client.cookies.get("ta_refresh")

    refreshed = client.post("/api/auth/refresh", headers=CSRF)
    second = client.cookies.get("ta_refresh")
    assert refreshed.status_code == 200
    assert refreshed.json()["access_token"]
    assert second and second != first

    use_refresh_cookie(client, first)
    assert client.post("/api/auth/refresh", headers=CSRF).status_code == 401

    use_refresh_cookie(client, second)
    assert client.post("/api/auth/refresh", headers=CSRF).status_code == 401


def test_refresh_requires_the_csrf_header(client: TestClient) -> None:
    register(client)
    assert client.post("/api/auth/refresh").status_code == 403


def test_access_token_is_not_accepted_as_refresh_token(client: TestClient) -> None:
    access = register(client)["access_token"]
    use_refresh_cookie(client, access)

    assert client.post("/api/auth/refresh", headers=CSRF).status_code == 401


def test_logout_clears_cookie_and_ends_the_session(client: TestClient) -> None:
    register(client)
    token = client.cookies.get("ta_refresh")

    response = client.post("/api/auth/logout", headers=CSRF)
    assert response.status_code == 204
    assert (
        'ta_refresh=""' in response.headers["set-cookie"]
        or "Max-Age=0" in response.headers["set-cookie"]
    )

    use_refresh_cookie(client, token)
    assert client.post("/api/auth/refresh", headers=CSRF).status_code == 401


def test_repeated_failed_logins_are_rate_limited(client: TestClient) -> None:
    register(client)
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "ala@example.com", "password": "nope-nope"})

    response = client.post(
        "/api/auth/login", json={"email": "ala@example.com", "password": PASSWORD}
    )

    assert response.status_code == 429
    assert int(response.headers["retry-after"]) > 0


def test_password_never_reaches_the_logs(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    register(client)
    client.post("/api/auth/login", json={"email": "ala@example.com", "password": PASSWORD})
    client.post("/api/auth/login", json={"email": "ala@example.com", "password": "wrong-one!"})

    assert PASSWORD not in caplog.text
    assert "wrong-one!" not in caplog.text


def test_production_cookie_works_across_sites_and_partitioned(
    settings: Settings, engine: object, storage: object
) -> None:
    """GitHub Pages and Render are different sites: SameSite=None; Secure, and Partitioned
    (CHIPS), so browsers that block third-party cookies but allow partitioned ones keep the
    session (the app is always the top-level site)."""
    from app.main import create_app

    production = settings.model_copy(
        update={"environment": "production", "cors_origins": ["https://example.github.io"]}
    )
    with TestClient(create_app(production, engine=engine, storage=storage)) as client:  # type: ignore[arg-type]
        response = client.post(
            "/api/auth/register",
            json={"email": "ala@example.com", "password": PASSWORD, "display_name": "Ala"},
        )
        assert response.status_code == 201, response.text
        cookie = response.headers["set-cookie"]
        for attribute in ("HttpOnly", "Secure", "SameSite=none", "Partitioned"):
            assert attribute.lower() in cookie.lower()
        token = response.json()["access_token"]
        out = client.post("/api/auth/logout", headers={**CSRF, **bearer(token)})
        assert "partitioned" in out.headers["set-cookie"].lower()
