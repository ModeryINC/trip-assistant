"""Writes the OpenAPI contract the frontend builds against: `uv run python -m app.openapi`."""

import json
from pathlib import Path

from fastapi import FastAPI
from pydantic import SecretStr

CONTRACT = "frontend/src/services/api/openapi.json"


def render(app: FastAPI) -> str:
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False, sort_keys=True) + "\n"


def main() -> None:
    from app.config import Settings
    from app.db import make_engine
    from app.main import create_app

    settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        environment="test",
        database_url="sqlite://",
        jwt_secret=SecretStr("contract-export-only-" + "x" * 32),
    )
    target = Path(__file__).resolve().parents[2] / CONTRACT
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        render(create_app(settings, engine=make_engine("sqlite://"))), "utf-8", newline="\n"
    )
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
