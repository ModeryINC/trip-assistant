"""Section 12: what others may see. Trips are reached by their share token only (never by
id, so a private trip cannot be found by guessing), places are rounded to about 1 km and
GPX tracks stay with the owner."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.deps import CurrentUser, DbSession, MaybeUser
from app.models import Entry, Like, Photo, ReportStatus, Trip, TripVisibility, User
from app.routers.reports import report_of, story_of
from app.schemas.auth import UserOut
from app.schemas.community import (
    AuthorOut,
    LikeOut,
    ProfileOut,
    ProfileUpdate,
    SharedEntryOut,
    SharedPhotoOut,
    SharedTripOut,
    TripCardOut,
)
from app.schemas.trips import Page
from app.services.photos import (
    EXTENSIONS,
    MAX_BYTES,
    URL_SECONDS,
    is_supported_image,
    remove_files,
    require_storage,
)
from app.services.trips import not_found
from app.storage import PhotoStorage

router = APIRouter(tags=["community"])
Storage = Annotated[PhotoStorage, Depends(require_storage)]
PLACE_DECIMALS = 2  # 0.01° ≈ 1.1 km: the owner chose "about 1 km" for others


def _storage(request: Request) -> PhotoStorage | None:
    storage: PhotoStorage | None = request.app.state.storage
    return storage


MaybeStorage = Annotated[PhotoStorage | None, Depends(_storage)]


def _url(storage: PhotoStorage | None, path: str | None) -> str | None:
    return storage.signed_url(path, URL_SECONDS) if storage and path else None


def _author(user: User, storage: PhotoStorage | None) -> AuthorOut:
    return AuthorOut(
        id=user.id, display_name=user.display_name, avatar_url=_url(storage, user.avatar_path)
    )


def _round(value: float | None) -> float | None:
    return None if value is None else round(value, PLACE_DECIMALS)


def _likes(db: Session, trip: Trip) -> int:
    return db.scalar(select(func.count()).where(Like.trip_id == trip.id)) or 0


def _card(db: Session, trip: Trip, storage: PhotoStorage | None) -> TripCardOut:
    owner = db.get(User, trip.owner_id)
    assert owner is not None  # noqa: S101 - owner_id is a foreign key
    cover = db.scalar(
        select(Photo.storage_path)
        .join(Entry, Photo.entry_id == Entry.id)
        .where(Entry.trip_id == trip.id)
        .order_by(Entry.taken_at, Photo.created_at)
        .limit(1)
    )
    return TripCardOut(
        share_token=trip.share_token or "",
        title=trip.title,
        description=trip.description,
        start_date=trip.start_date,
        end_date=trip.end_date,
        status=trip.status,
        author=_author(owner, storage),
        entry_count=db.scalar(select(func.count()).where(Entry.trip_id == trip.id)) or 0,
        cover_url=_url(storage, cover),
        likes=_likes(db, trip),
        updated_at=trip.updated_at,
    )


def _shared(db: Session, token: str) -> Trip:
    trip = db.scalar(select(Trip).where(Trip.share_token == token))
    if trip is None or trip.visibility is TripVisibility.PRIVATE:
        raise not_found()
    return trip


@router.get("/shared/{token}")
def shared_trip(token: str, db: DbSession, storage: MaybeStorage, user: MaybeUser) -> SharedTripOut:
    trip = _shared(db, token)
    entries = db.scalars(
        select(Entry).where(Entry.trip_id == trip.id).order_by(Entry.taken_at, Entry.id)
    )
    liked = user is not None and db.get(Like, (user.id, trip.id)) is not None
    report = report_of(db, trip)
    return SharedTripOut(
        **_card(db, trip, storage).model_dump(),
        liked=liked,
        report=story_of(report) if report and report.status == ReportStatus.FINAL else None,
        entries=[
            SharedEntryOut(
                id=e.id,
                title=e.title,
                body=e.body,
                lat=_round(e.lat),
                lng=_round(e.lng),
                # the terrain height of the exact spot would undo the rounding above
                weather={k: v for k, v in e.weather.items() if k != "elevation_m"}
                if e.weather
                else None,
                tags=e.tags,
                taken_at=e.taken_at,
                photos=[
                    SharedPhotoOut(
                        id=p.id,
                        url=storage.signed_url(p.storage_path, URL_SECONDS),
                        width=p.width,
                        height=p.height,
                    )
                    for p in sorted(e.photos, key=lambda p: p.created_at)
                    if storage
                ],
            )
            for e in entries
        ],
    )


@router.get("/discover")
def discover(
    db: DbSession,
    storage: MaybeStorage,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Page[TripCardOut]:
    public = select(Trip).where(Trip.visibility == TripVisibility.PUBLIC)
    total = db.scalar(select(func.count()).select_from(public.subquery())) or 0
    trips = db.scalars(public.order_by(Trip.updated_at.desc(), Trip.id).limit(limit).offset(offset))
    return Page(items=[_card(db, t, storage) for t in trips], total=total)


@router.get("/users/{user_id}")
def profile(user_id: uuid.UUID, db: DbSession, storage: MaybeStorage) -> ProfileOut:
    user = db.get(User, user_id)
    if user is None:
        raise not_found()
    trips = db.scalars(
        select(Trip)
        .where(Trip.owner_id == user.id, Trip.visibility == TripVisibility.PUBLIC)
        .order_by(Trip.updated_at.desc(), Trip.id)
        .limit(100)
    )
    return ProfileOut(
        **_author(user, storage).model_dump(),
        bio=user.bio,
        trips=[_card(db, t, storage) for t in trips],
    )


def me_out(user: User, storage: PhotoStorage | None) -> UserOut:
    out = UserOut.model_validate(user)
    out.avatar_url = _url(storage, user.avatar_path)
    return out


@router.patch("/me")
def update_me(
    changes: ProfileUpdate, user: CurrentUser, db: DbSession, storage: MaybeStorage
) -> UserOut:
    for name, value in changes.model_dump(exclude_unset=True).items():
        if name == "display_name" and value is None:
            continue
        setattr(user, name, (value or None) if name == "bio" else value)
    db.commit()
    return me_out(user, storage)


@router.put("/me/avatar")
def set_avatar(  # sync: storage and the database block, so a worker thread
    file: Annotated[UploadFile, File()], user: CurrentUser, db: DbSession, storage: Storage
) -> UserOut:
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "file_too_large")
    content_type = file.content_type or ""
    if not is_supported_image(data, content_type):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "unsupported_image")
    old = user.avatar_path
    path = f"{user.id}/avatar/{uuid.uuid4()}.{EXTENSIONS[content_type]}"
    storage.put(path, data, content_type)
    user.avatar_path = path
    db.commit()
    remove_files(storage, [old] if old else [])
    return me_out(user, storage)


@router.delete("/me/avatar", status_code=status.HTTP_204_NO_CONTENT)
def remove_avatar(user: CurrentUser, db: DbSession, storage: MaybeStorage) -> None:
    old = user.avatar_path
    user.avatar_path = None
    db.commit()
    remove_files(storage, [old] if old else [])


@router.put("/shared/{token}/like")
def like(token: str, user: CurrentUser, db: DbSession) -> LikeOut:
    trip = _shared(db, token)
    if db.get(Like, (user.id, trip.id)) is None:
        db.add(Like(user_id=user.id, trip_id=trip.id))
        db.commit()
    return LikeOut(likes=_likes(db, trip), liked=True)


@router.delete("/shared/{token}/like")
def unlike(token: str, user: CurrentUser, db: DbSession) -> LikeOut:
    trip = _shared(db, token)
    if (existing := db.get(Like, (user.id, trip.id))) is not None:
        db.delete(existing)
        db.commit()
    return LikeOut(likes=_likes(db, trip), liked=False)
