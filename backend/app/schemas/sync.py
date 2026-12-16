import uuid
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, Field

from app.schemas.trips import EntryData, TripFields


class _Operation(BaseModel):
    client_id: uuid.UUID
    updated_at: AwareDatetime


class UpsertTrip(_Operation):
    op: Literal["upsert_trip"]
    data: TripFields


class DeleteTrip(_Operation):
    op: Literal["delete_trip"]


class UpsertEntry(_Operation):
    op: Literal["upsert_entry"]
    trip_client_id: uuid.UUID
    data: EntryData


class DeleteEntry(_Operation):
    op: Literal["delete_entry"]
    trip_client_id: uuid.UUID


Operation = Annotated[
    UpsertTrip | DeleteTrip | UpsertEntry | DeleteEntry, Field(discriminator="op")
]


class SyncRequest(BaseModel):
    operations: list[Operation] = Field(max_length=200)


class SyncResult(BaseModel):
    client_id: uuid.UUID
    status: Literal["applied", "skipped", "not_found"]
    id: uuid.UUID | None = None


class SyncResponse(BaseModel):
    results: list[SyncResult]
