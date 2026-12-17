import uuid
from datetime import date, datetime
from typing import Annotated, Any

from pydantic import BaseModel, Field, StringConstraints

from app.models import TripStatus
from app.schemas.reports import Story

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class ProfileUpdate(BaseModel):
    display_name: Name | None = None
    bio: str | None = Field(default=None, max_length=500)


class AuthorOut(BaseModel):
    id: uuid.UUID
    display_name: str
    avatar_url: str | None


class SharedPhotoOut(BaseModel):
    id: uuid.UUID
    url: str
    width: int | None
    height: int | None


class SharedEntryOut(BaseModel):
    """An entry as others see it: the place rounded to about 1 km, no altitude or accuracy."""

    id: uuid.UUID
    title: str
    body: str | None
    lat: float | None
    lng: float | None
    weather: dict[str, Any] | None
    tags: list[str]
    taken_at: datetime
    photos: list[SharedPhotoOut]


class TripCardOut(BaseModel):
    share_token: str
    title: str
    description: str | None
    start_date: date | None
    end_date: date | None
    status: TripStatus
    author: AuthorOut
    entry_count: int
    cover_url: str | None
    likes: int
    updated_at: datetime


class SharedTripOut(TripCardOut):
    liked: bool
    entries: list[SharedEntryOut]
    report: Story | None = Field(description="The AI report, once the owner marked it final.")


class ProfileOut(AuthorOut):
    bio: str | None
    trips: list[TripCardOut]


class LikeOut(BaseModel):
    likes: int
    liked: bool
