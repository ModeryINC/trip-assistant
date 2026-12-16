import uuid
from datetime import datetime, timedelta
from typing import Any, Literal

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.config import Settings
from app.db import utcnow

ALGORITHM = "HS256"
TokenType = Literal["access", "refresh"]

_hasher = PasswordHasher()
# Verified when the e-mail is unknown, so both failures take the same time.
_DUMMY_HASH = _hasher.hash("timing-equaliser-not-a-real-password")


class InvalidTokenError(Exception):
    pass


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def _encode(claims: dict[str, Any], settings: Settings) -> str:
    return jwt.encode(  # pyright: ignore[reportUnknownMemberType]
        claims, settings.jwt_secret.get_secret_value(), algorithm=ALGORITHM
    )


def create_access_token(user_id: str, settings: Settings, *, now: datetime | None = None) -> str:
    issued = now or utcnow()
    return _encode(
        {
            "sub": user_id,
            "type": "access",
            "iat": issued,
            "exp": issued + timedelta(minutes=settings.access_token_minutes),
        },
        settings,
    )


def create_refresh_token(
    user_id: str, token_id: uuid.UUID, family_id: uuid.UUID, settings: Settings
) -> str:
    issued = utcnow()
    return _encode(
        {
            "sub": user_id,
            "type": "refresh",
            "jti": str(token_id),
            "fam": str(family_id),
            "iat": issued,
            "exp": issued + timedelta(days=settings.refresh_token_days),
        },
        settings,
    )


def decode_token(token: str, expected: TokenType, settings: Settings) -> dict[str, Any]:
    try:
        claims: dict[str, Any] = jwt.decode(  # pyright: ignore[reportUnknownMemberType]
            token,
            settings.jwt_secret.get_secret_value(),
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp", "type"]},
        )
    except jwt.PyJWTError as error:
        raise InvalidTokenError from error
    if claims["type"] != expected:
        raise InvalidTokenError
    return claims
