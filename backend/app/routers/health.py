from typing import Literal

from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel
from sqlalchemy import Engine, text

from app.config import Settings

router = APIRouter(tags=["health"])


class HealthChecks(BaseModel):
    database: Literal["ok", "error"]
    storage: Literal["configured", "not_configured"]


class Health(BaseModel):
    status: Literal["ok", "degraded"]
    version: str
    commit: str
    checks: HealthChecks


def _database_ok(engine: Engine) -> bool:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception:
        return False
    return True


@router.get("/health", responses={503: {"model": Health}})
def health(request: Request, response: Response) -> Health:
    settings: Settings = request.app.state.settings
    database_ok = _database_ok(request.app.state.engine)
    if not database_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return Health(
        status="ok" if database_ok else "degraded",
        version=settings.app_version,
        commit=settings.commit_sha,
        checks=HealthChecks(
            database="ok" if database_ok else "error",
            storage="configured" if request.app.state.storage else "not_configured",
        ),
    )
