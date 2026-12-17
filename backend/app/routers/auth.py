import uuid
from contextlib import suppress
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import Settings
from app.db import utcnow
from app.deps import AppSettings, CurrentUser, DbSession, require_csrf_header
from app.models import RefreshToken, User
from app.ratelimit import LoginRateLimiter
from app.routers.community import me_out
from app.schemas.auth import Credentials, Registration, TokenOut, UserOut
from app.security import (
    InvalidTokenError,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)

COOKIE = "ta_refresh"
COOKIE_PATH = "/api/auth"


def _partition(response: Response, settings: Settings) -> None:
    """Marks the cookie just set as Partitioned (CHIPS) in production. By hand: Python before
    3.14 (Render and CI run 3.13) has no such cookie attribute, and Starlette refuses it there."""
    if not settings.secure_cookies:
        return
    headers = response.raw_headers
    for i in range(len(headers) - 1, -1, -1):
        name, value = headers[i]
        if name == b"set-cookie":
            headers[i] = (name, value + b"; Partitioned")
            return


router = APIRouter(tags=["auth"])


def _limiter(request: Request) -> LoginRateLimiter:
    limiter: LoginRateLimiter = request.app.state.login_limiter
    return limiter


def _issue(
    user: User, db: Session, settings: Settings, response: Response, family: uuid.UUID
) -> TokenOut:
    token = RefreshToken(
        user_id=user.id,
        family_id=family,
        expires_at=utcnow() + timedelta(days=settings.refresh_token_days),
    )
    db.add(token)
    db.commit()
    response.set_cookie(
        COOKIE,
        create_refresh_token(str(user.id), token.id, family, settings),
        max_age=settings.refresh_token_days * 24 * 3600,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.secure_cookies,
        # Frontend (GitHub Pages) and API (Render) are different sites in production. A
        # partitioned cookie (CHIPS) survives where third-party cookies are blocked but
        # partitioned ones are not: the app is always the top-level site.
        samesite="none" if settings.secure_cookies else "lax",
    )
    _partition(response, settings)
    return TokenOut(
        access_token=create_access_token(str(user.id), settings),
        expires_in=settings.access_token_minutes * 60,
        user=UserOut.model_validate(user),
    )


def _revoke_family(db: Session, family: uuid.UUID) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    db.commit()


def _email_taken(db: Session, email: str) -> bool:
    return db.scalar(select(User.id).where(User.email == email)) is not None


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(
    data: Registration, response: Response, db: DbSession, settings: AppSettings
) -> TokenOut:
    taken = HTTPException(status.HTTP_409_CONFLICT, "email_taken")
    if _email_taken(db, data.email):
        raise taken
    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        display_name=data.display_name,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        # Two sign-ups for one address at once: both passed the check, the unique index decides.
        db.rollback()
        raise taken from None
    return _issue(user, db, settings, response, uuid.uuid4())


@router.post("/auth/login")
def login(
    data: Credentials,
    response: Response,
    db: DbSession,
    settings: AppSettings,
    limiter: Annotated[LoginRateLimiter, Depends(_limiter)],
) -> TokenOut:
    wait = limiter.retry_after(data.email)
    if wait:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts", {"Retry-After": str(wait)}
        )
    user = db.scalar(select(User).where(User.email == data.email))
    if not verify_password(user.password_hash if user else None, data.password) or user is None:
        limiter.fail(data.email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_credentials")
    limiter.reset(data.email)
    return _issue(user, db, settings, response, uuid.uuid4())


@router.post("/auth/refresh", dependencies=[Depends(require_csrf_header)])
def refresh(
    response: Response,
    db: DbSession,
    settings: AppSettings,
    ta_refresh: Annotated[str | None, Cookie()] = None,
) -> TokenOut:
    invalid = HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_refresh_token")
    if not ta_refresh:
        raise invalid
    try:
        claims = decode_token(ta_refresh, "refresh", settings)
        token = db.get(RefreshToken, uuid.UUID(claims["jti"]))
    except (InvalidTokenError, KeyError, ValueError):
        raise invalid from None
    if token is None or token.revoked_at is not None:
        raise invalid
    if token.used_at is not None:
        # A rotated token came back: someone else holds a copy. End the whole login.
        _revoke_family(db, token.family_id)
        raise invalid
    user = db.get(User, token.user_id)
    if user is None:
        raise invalid
    token.used_at = utcnow()
    return _issue(user, db, settings, response, token.family_id)


@router.post(
    "/auth/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf_header)],
)
def logout(
    response: Response,
    db: DbSession,
    settings: AppSettings,
    ta_refresh: Annotated[str | None, Cookie()] = None,
) -> None:
    if ta_refresh:
        with suppress(InvalidTokenError, KeyError, ValueError):
            _revoke_family(db, uuid.UUID(decode_token(ta_refresh, "refresh", settings)["fam"]))
    response.delete_cookie(
        COOKIE,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="none" if settings.secure_cookies else "lax",
    )
    _partition(response, settings)  # must match, or the cookie stays


@router.get("/me")
def me(user: CurrentUser, request: Request) -> UserOut:
    return me_out(user, request.app.state.storage)
