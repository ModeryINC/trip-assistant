import json
from pathlib import Path

from app.config import Settings
from app.db import make_engine
from app.main import create_app
from app.openapi import CONTRACT, render

ROOT = Path(__file__).resolve().parents[2]


def test_committed_contract_matches_the_api(settings: Settings) -> None:
    current = render(create_app(settings, engine=make_engine("sqlite://")))

    assert (ROOT / CONTRACT).read_text(encoding="utf-8") == current, (
        "API changed: run `uv run python -m app.openapi` and commit "
        f"{CONTRACT} so the frontend sees the new contract"
    )


def test_contract_documents_the_core_paths() -> None:
    paths = json.loads((ROOT / CONTRACT).read_text(encoding="utf-8"))["paths"]
    for path in ("/api/auth/login", "/api/trips", "/api/sync", "/api/entries/{entry_id}/photos"):
        assert path in paths
