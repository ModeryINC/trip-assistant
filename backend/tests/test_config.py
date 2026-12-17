import pytest

from app.config import ConfigError, Settings, load_settings

VALID = {"DATABASE_URL": "sqlite://", "JWT_SECRET": "x" * 32}


def test_missing_required_variables_are_named_in_one_clear_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for name in VALID:
        monkeypatch.delenv(name, raising=False)

    with pytest.raises(ConfigError) as error:
        load_settings(env_file=None)

    message = str(error.value)
    assert "DATABASE_URL" in message
    assert "JWT_SECRET" in message
    assert ".env.example" in message


def test_short_jwt_secret_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "sqlite://")
    monkeypatch.setenv("JWT_SECRET", "too-short")

    with pytest.raises(ConfigError, match="JWT_SECRET"):
        load_settings(env_file=None)


def test_secrets_never_appear_in_repr(monkeypatch: pytest.MonkeyPatch) -> None:
    for name, value in VALID.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-secret-value")

    settings = load_settings(env_file=None)

    assert isinstance(settings, Settings)
    assert "x" * 32 not in repr(settings)
    assert "gemini-secret-value" not in repr(settings)
    assert settings.jwt_secret.get_secret_value() == "x" * 32


@pytest.mark.parametrize(
    ("given", "used"),
    [
        (
            "postgresql://u:p@db.example.com:5432/postgres",
            "postgresql+psycopg://u:p@db.example.com:5432/postgres",
        ),
        (
            "postgres://u:p@db.example.com/postgres",
            "postgresql+psycopg://u:p@db.example.com/postgres",
        ),
        ("postgresql+psycopg://u:p@h/d", "postgresql+psycopg://u:p@h/d"),
        ("sqlite:///./dev.db", "sqlite:///./dev.db"),
    ],
)
def test_a_postgres_url_pasted_from_supabase_uses_psycopg_3(
    monkeypatch: pytest.MonkeyPatch, given: str, used: str
) -> None:
    monkeypatch.setenv("DATABASE_URL", given)
    monkeypatch.setenv("JWT_SECRET", "x" * 32)
    assert load_settings(env_file=None).database_url == used


def test_commit_comes_from_render_when_not_set(monkeypatch: pytest.MonkeyPatch) -> None:
    for name, value in VALID.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("COMMIT_SHA", raising=False)
    monkeypatch.setenv("RENDER_GIT_COMMIT", "5f47694abc")
    assert load_settings(env_file=None).commit_sha == "5f47694abc"

    monkeypatch.setenv("COMMIT_SHA", "1234567")  # set by hand: wins
    assert load_settings(env_file=None).commit_sha == "1234567"
