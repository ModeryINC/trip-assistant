from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, ValidationError, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class ConfigError(RuntimeError):
    """Raised at startup when the environment is incomplete or invalid."""


class Settings(BaseSettings):
    """Runtime configuration, read only from environment variables (see .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore", frozen=True)

    environment: Literal["development", "test", "production"] = "development"
    app_version: str = "0.1.0"
    # COMMIT_SHA when set; on Render, the commit it deployed (it sets RENDER_GIT_COMMIT itself)
    commit_sha: str = Field(
        default="dev", validation_alias=AliasChoices("COMMIT_SHA", "RENDER_GIT_COMMIT")
    )

    database_url: str
    jwt_secret: SecretStr = Field(min_length=32)
    access_token_minutes: int = 15
    refresh_token_days: int = 30

    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:4173"]

    supabase_url: str | None = None
    supabase_service_key: SecretStr | None = None
    supabase_bucket: str = "photos"
    open_meteo_enabled: bool = True
    gemini_api_key: SecretStr | None = None
    gemini_model: str | None = None

    @field_validator("database_url")
    @classmethod
    def _psycopg(cls, url: str) -> str:
        """Supabase and Render hand out postgresql:// (or postgres://) URLs, which SQLAlchemy
        reads as psycopg2; this app ships psycopg 3, so the pasted URL works as it is."""
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url

    @property
    def secure_cookies(self) -> bool:
        return self.environment == "production"


def load_settings(env_file: str | None = ".env") -> Settings:
    try:
        return Settings(_env_file=env_file)  # type: ignore[call-arg]
    except ValidationError as error:
        problems = [
            f"{'_'.join(str(part) for part in issue['loc']).upper()}: {issue['msg']}"
            for issue in error.errors()
        ]
        raise ConfigError(
            "Invalid configuration — set these environment variables "
            "(see backend/.env.example):\n  " + "\n  ".join(problems)
        ) from None


@lru_cache
def get_settings() -> Settings:
    return load_settings()
