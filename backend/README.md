# Trip Assistant — backend

FastAPI service. Python ≥ 3.13, managed with [uv](https://docs.astral.sh/uv/).

```sh
uv sync
uv run python -m alembic upgrade head
uv run python -m uvicorn app.main:create_app --factory --reload   # http://localhost:8000/api/health
uv run python -m pytest
uv run python -m ruff check . && uv run python -m ruff format --check .
uv run python -m pyright
```

On Windows with App Control, build SQLAlchemy without C extensions once:
`DISABLE_SQLALCHEMY_CEXT=1 UV_NO_BINARY_PACKAGE=sqlalchemy uv sync --reinstall-package sqlalchemy`.
Local tests use SQLite; CI also runs them on Postgres.

Tools run through `python -m` so they also work where Windows App Control blocks venv launchers.
Configuration comes from environment variables; see `.env.example`.
