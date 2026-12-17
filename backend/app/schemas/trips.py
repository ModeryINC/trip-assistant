import uuid
from datetime import date, datetime
from typing import Annotated, Any

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.models import TripStatus, TripVisibility

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Tag = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]


class Page[T](BaseModel):
    items: list[T]
    total: int


def _not_null[T](value: T | None) -> T:
    """A PATCH may leave a required field out, but not clear it."""
    if value is None:
        raise ValueError("must not be null")
    return value


class TripFields(BaseModel):
    title: Title
    description: str | None = Field(default=None, max_length=10_000)
    start_date: date | None = None
    end_date: date | None = None


class TripCreate(TripFields):
    client_id: uuid.UUID | None = None


class TripUpdate(BaseModel):
    title: Title | None = None
    description: str | None = Field(default=None, max_length=10_000)
    start_date: date | None = None
    end_date: date | None = None
    status: TripStatus | None = None
    visibility: TripVisibility | None = None

    _required = field_validator("title", "status", "visibility")(_not_null)


class TripOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID
    title: str
    description: str | None
    start_date: date | None
    end_date: date | None
    status: TripStatus
    visibility: TripVisibility
    share_token: str | None
    created_at: datetime
    updated_at: datetime


class EntryFields(BaseModel):
    body: str | None = Field(default=None, max_length=20_000)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)
    altitude: float | None = None
    weather: dict[str, Any] | None = None
    tags: list[Tag] = Field(default_factory=list[Tag], max_length=20)
    taken_at: AwareDatetime | None = None


class EntryCreate(EntryFields):
    client_id: uuid.UUID
    title: Title


class EntryData(EntryFields):
    """Entry payload inside a sync operation (ids travel on the operation)."""

    title: Title


class EntryUpdate(EntryFields):
    title: Title | None = None
    tags: list[Tag] | None = Field(default=None, max_length=20)  # type: ignore[assignment]

    _required = field_validator("title", "tags", "taken_at")(_not_null)


class EntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    trip_id: uuid.UUID
    client_id: uuid.UUID
    title: str
    body: str | None
    lat: float | None
    lng: float | None
    accuracy: float | None
    altitude: float | None
    weather: dict[str, Any] | None
    tags: list[str]
    taken_at: datetime
    created_at: datetime
    updated_at: datetime
