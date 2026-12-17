import enum
import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base, Timestamped, utcnow


def new_id() -> uuid.UUID:
    return uuid.uuid4()


def enum_values(members: type[enum.StrEnum]) -> list[str]:
    return [member.value for member in members]


def str_enum(cls: type[enum.StrEnum]) -> Enum:
    """Stored as its lowercase value in a VARCHAR, so new members need no ALTER TYPE."""
    return Enum(cls, values_callable=enum_values, native_enum=False, length=16)


class TripVisibility(enum.StrEnum):
    PRIVATE = "private"
    LINK = "link"
    PUBLIC = "public"


class TripStatus(enum.StrEnum):
    ACTIVE = "active"
    FINISHED = "finished"


class ReportStatus(enum.StrEnum):
    DRAFT = "draft"
    FINAL = "final"


class User(Timestamped, Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    display_name: Mapped[str] = mapped_column(String(80))
    bio: Mapped[str | None] = mapped_column(Text)
    avatar_path: Mapped[str | None] = mapped_column(String(255))
    # AI reports: a bucket of AI_CAPACITY tokens, one back every AI_REFILL (app/services/ai.py)
    ai_tokens: Mapped[float | None] = mapped_column(Float)
    ai_tokens_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RefreshToken(Base):
    """One row per issued refresh token; a family shares one login, for reuse detection."""

    __tablename__ = "refresh_tokens"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    family_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Trip(Timestamped, Base):
    __tablename__ = "trips"
    __table_args__ = (UniqueConstraint("owner_id", "client_id"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    client_id: Mapped[uuid.UUID] = mapped_column(Uuid, default=new_id)
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(Text)
    start_date: Mapped[date | None]
    end_date: Mapped[date | None]
    status: Mapped[TripStatus] = mapped_column(str_enum(TripStatus), default=TripStatus.ACTIVE)
    visibility: Mapped[TripVisibility] = mapped_column(
        str_enum(TripVisibility), default=TripVisibility.PRIVATE
    )
    share_token: Mapped[str | None] = mapped_column(String(64), unique=True)

    entries: Mapped[list["Entry"]] = relationship(
        back_populates="trip", cascade="all, delete-orphan", passive_deletes=True
    )
    tracks: Mapped[list["GpxTrack"]] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    likes: Mapped[list["Like"]] = relationship(cascade="all, delete-orphan", passive_deletes=True)
    reports: Mapped[list["Report"]] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )


class Entry(Timestamped, Base):
    __tablename__ = "entries"
    __table_args__ = (UniqueConstraint("trip_id", "client_id"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    trip_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("trips.id", ondelete="CASCADE"), index=True
    )
    client_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str | None] = mapped_column(Text)
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    accuracy: Mapped[float | None] = mapped_column(Float)
    altitude: Mapped[float | None] = mapped_column(Float)
    weather: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    taken_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    trip: Mapped[Trip] = relationship(back_populates="entries")
    photos: Mapped[list["Photo"]] = relationship(cascade="all, delete-orphan", passive_deletes=True)


class Photo(Base):
    __tablename__ = "photos"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    entry_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("entries.id", ondelete="CASCADE"), index=True
    )
    storage_path: Mapped[str] = mapped_column(String(255), unique=True)
    content_type: Mapped[str] = mapped_column(String(32))
    size_bytes: Mapped[int] = mapped_column(Integer)
    width: Mapped[int | None] = mapped_column(Integer)
    height: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class GpxTrack(Timestamped, Base):
    """A route imported from a GPX file, simplified on the device (up to TRACK_POINTS).

    points: [lat, lng, elevation m or null, unix time s or null]. Distance and climb were
    measured on the device from the whole file; elevation_filled: the server looked up the
    elevations the file lacked (Open-Meteo) and measured the climb again.
    """

    __tablename__ = "gpx_tracks"
    __table_args__ = (UniqueConstraint("trip_id", "client_id"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    trip_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("trips.id", ondelete="CASCADE"), index=True
    )
    client_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    name: Mapped[str] = mapped_column(String(120))
    points: Mapped[list[list[float | None]]] = mapped_column(JSON)
    distance_m: Mapped[float] = mapped_column(Float)
    elevation_gain_m: Mapped[float | None] = mapped_column(Float)
    elevation_loss_m: Mapped[float | None] = mapped_column(Float)
    elevation_filled: Mapped[bool] = mapped_column(Boolean, default=False)


class Like(Base):
    __tablename__ = "likes"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    trip_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("trips.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Report(Timestamped, Base):
    __tablename__ = "reports"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    trip_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("trips.id", ondelete="CASCADE"), index=True
    )
    content: Mapped[str] = mapped_column(Text)
    status: Mapped[ReportStatus] = mapped_column(str_enum(ReportStatus), default=ReportStatus.DRAFT)
    model: Mapped[str | None] = mapped_column(String(64))
