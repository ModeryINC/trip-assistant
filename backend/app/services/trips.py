import secrets
import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Entry, GpxTrack, Trip, TripVisibility, User


def as_utc(moment: datetime) -> datetime:
    """SQLite drops tzinfo; every stored time is UTC."""
    return moment.replace(tzinfo=UTC) if moment.tzinfo is None else moment.astimezone(UTC)


def not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")


def owned_trip(db: Session, user: User, trip_id: uuid.UUID) -> Trip:
    trip = db.get(Trip, trip_id)
    if trip is None or trip.owner_id != user.id:
        raise not_found()
    return trip


def owned_entry(db: Session, user: User, entry_id: uuid.UUID) -> Entry:
    entry = db.get(Entry, entry_id)
    if entry is None or entry.trip.owner_id != user.id:
        raise not_found()
    return entry


def trip_by_client_id(db: Session, user: User, client_id: uuid.UUID) -> Trip | None:
    return db.scalar(select(Trip).where(Trip.owner_id == user.id, Trip.client_id == client_id))


def entry_by_client_id(db: Session, trip: Trip, client_id: uuid.UUID) -> Entry | None:
    return db.scalar(select(Entry).where(Entry.trip_id == trip.id, Entry.client_id == client_id))


def track_by_client_id(db: Session, trip: Trip, client_id: uuid.UUID) -> GpxTrack | None:
    return db.scalar(
        select(GpxTrack).where(GpxTrack.trip_id == trip.id, GpxTrack.client_id == client_id)
    )


def apply_visibility(trip: Trip, visibility: TripVisibility) -> None:
    trip.visibility = visibility
    if visibility is TripVisibility.PRIVATE:
        trip.share_token = None  # revokes the old link
    elif trip.share_token is None:
        trip.share_token = secrets.token_urlsafe(16)
