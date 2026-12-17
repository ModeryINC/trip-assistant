import uuid
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, Field

from app.models import TripStatus, TripVisibility
from app.schemas.tracks import TrackData
from app.schemas.trips import EntryData, TripFields


class _Operation(BaseModel):
    client_id: uuid.UUID
    updated_at: AwareDatetime


class SyncTripData(TripFields):
    """Trip payload inside a sync operation; status and visibility: None keeps them as they are."""

    status: TripStatus | None = None
    visibility: TripVisibility | None = None


class UpsertTrip(_Operation):
    op: Literal["upsert_trip"]
    data: SyncTripData


class DeleteTrip(_Operation):
    op: Literal["delete_trip"]


class UpsertEntry(_Operation):
    op: Literal["upsert_entry"]
    trip_client_id: uuid.UUID
    data: EntryData


class DeleteEntry(_Operation):
    op: Literal["delete_entry"]
    trip_client_id: uuid.UUID


class UpsertTrack(_Operation):
    op: Literal["upsert_track"]
    trip_client_id: uuid.UUID
    data: TrackData


class DeleteTrack(_Operation):
    op: Literal["delete_track"]
    trip_client_id: uuid.UUID


Operation = Annotated[
    UpsertTrip | DeleteTrip | UpsertEntry | DeleteEntry | UpsertTrack | DeleteTrack,
    Field(discriminator="op"),
]


class SyncRequest(BaseModel):
    operations: list[Operation] = Field(max_length=200)


class SyncResult(BaseModel):
    client_id: uuid.UUID
    status: Literal["applied", "skipped", "not_found"]
    id: uuid.UUID | None = None


class SyncResponse(BaseModel):
    results: list[SyncResult]
