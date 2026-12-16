# Trip Assistant — backend

FastAPI service. Python ≥ 3.13, managed with [uv](https://docs.astral.sh/uv/).

```sh
uv sync
uv run python -m uvicorn app.main:app --reload   # http://localhost:8000/api/health
uv run python -m pytest
uv run python -m ruff check . && uv run python -m ruff format --check .
uv run python -m pyright
```

Tools run through `python -m` so they also work where Windows App Control blocks venv launchers.
Configuration comes from environment variables; see `.env.example`.
