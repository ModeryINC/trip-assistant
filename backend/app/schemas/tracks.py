import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.trips import Title

TRACK_POINTS = 2500  # the device keeps about 2000 after simplifying

Lat = Annotated[float, Field(ge=-90, le=90)]
Lng = Annotated[float, Field(ge=-180, le=180)]
Elevation = Annotated[float, Field(ge=-500, le=9000)]
Point = tuple[Lat, Lng, Elevation | None, int | None]
"""[lat, lng, elevation m or null, unix time s or null]"""


class TrackData(BaseModel):
    """A track inside a sync operation: simplified on the device, measured on the full file."""

    name: Title
    points: list[Point] = Field(min_length=2, max_length=TRACK_POINTS)
    distance_m: float = Field(ge=0)
    elevation_gain_m: float | None = Field(default=None, ge=0)
    elevation_loss_m: float | None = Field(default=None, ge=0)


class TrackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    trip_id: uuid.UUID
    client_id: uuid.UUID
    name: str
    points: list[Point]
    distance_m: float
    elevation_gain_m: float | None
    elevation_loss_m: float | None
    elevation_filled: bool
    created_at: datetime
    updated_at: datetime
