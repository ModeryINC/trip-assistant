import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import Settings
from app.db import get_db
from app.models import User
from app.security import InvalidTokenError, decode_token

_bearer = HTTPBearer(auto_error=False)


def get_settings_dep(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings_dep)]


def _unauthorized() -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED, "not_authenticated", {"WWW-Authenticate": "Bearer"}
    )


def current_user(
    db: DbSession,
    settings: AppSettings,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    if credentials is None:
        raise _unauthorized()
    try:
        claims = decode_token(credentials.credentials, "access", settings)
        user = db.get(User, uuid.UUID(claims["sub"]))
    except (InvalidTokenError, ValueError):
        raise _unauthorized() from None
    if user is None:
        raise _unauthorized()
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def require_csrf_header(request: Request) -> None:
    """Cookie-authenticated endpoints need a custom header: cross-site forms cannot send one."""
    if request.headers.get("x-requested-with") != "fetch":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "csrf_header_missing")


def optional_user(
    db: DbSession,
    settings: AppSettings,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User | None:
    """The signed-in user on a page anyone may read (a shared trip); None for a guest."""
    if credentials is None:
        return None
    try:
        return current_user(db, settings, credentials)
    except HTTPException:
        return None


MaybeUser = Annotated[User | None, Depends(optional_user)]
