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
