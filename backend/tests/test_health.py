import json
import logging
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import make_engine
from app.logs import JsonFormatter
from app.main import create_app


def test_health_reports_database_storage_version_and_commit(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "version": "0.1.0",
        "commit": "dev",
        "checks": {"database": "ok", "storage": "configured"},
    }


def test_health_is_503_when_the_database_is_unreachable(settings: Settings, tmp_path: Path) -> None:
    engine = make_engine(f"sqlite:///{tmp_path}/missing-dir/db.sqlite")
    with TestClient(create_app(settings, engine=engine)) as client:
        response = client.get("/api/health")

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert response.json()["checks"] == {"database": "error", "storage": "not_configured"}


def test_cors_allows_configured_frontend_origin(client: TestClient) -> None:
    response = client.options(
        "/api/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )

    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.headers["access-control-allow-credentials"] == "true"


def test_every_response_carries_a_request_id(client: TestClient) -> None:
    generated = client.get("/api/health").headers["x-request-id"]
    echoed = client.get("/api/health", headers={"X-Request-ID": "abc-123"}).headers["x-request-id"]

    assert len(generated) >= 16
    assert echoed == "abc-123"


def test_unhandled_errors_return_a_generic_500_and_are_logged_with_the_request_id(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    app = create_app(settings, engine=make_engine("sqlite://"))

    @app.get("/api/boom")
    def boom() -> None:
        raise RuntimeError("secret internal detail")

    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/api/boom", headers={"X-Request-ID": "req-1"})

    assert response.status_code == 500
    assert response.json() == {"detail": "internal_error", "request_id": "req-1"}
    assert "secret internal detail" not in response.text
    record = next(r for r in caplog.records if r.levelno == logging.ERROR)
    assert getattr(record, "request_id", None) == "req-1"


def test_json_formatter_writes_one_line_with_context() -> None:
    record = logging.LogRecord("app", logging.INFO, __file__, 1, "hello %s", ("world",), None)
    record.request_id = "r-9"

    line = JsonFormatter().format(record)

    assert "\n" not in line
    assert json.loads(line) | {"time": None} == {
        "time": None,
        "level": "INFO",
        "logger": "app",
        "message": "hello world",
        "request_id": "r-9",
    }
