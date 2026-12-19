import uuid
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Query, Request, Response, status
from sqlalchemy import func, select

from app.deps import CurrentUser, DbSession
from app.models import Entry, GpxTrack, Trip
from app.schemas.tracks import TrackOut
from app.schemas.trips import (
    EntryCreate,
    EntryOut,
    EntryUpdate,
    Page,
    TripCreate,
    TripOut,
    TripUpdate,
)
from app.services.conditions import enrich
from app.services.photos import entry_photo_paths, remove_files
from app.services.trips import (
    apply_visibility,
    entry_by_client_id,
    owned_entry,
    owned_trip,
    trip_by_client_id,
)

router = APIRouter(tags=["trips"])

Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


@router.get("/trips")
def list_trips(
    user: CurrentUser, db: DbSession, limit: Limit = 20, offset: Offset = 0
) -> Page[TripOut]:
    query = select(Trip).where(Trip.owner_id == user.id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    trips = db.scalars(query.order_by(Trip.created_at.desc(), Trip.id).limit(limit).offset(offset))
    return Page(items=[TripOut.model_validate(t) for t in trips], total=total)


@router.post("/trips", status_code=status.HTTP_201_CREATED)
def create_trip(data: TripCreate, user: CurrentUser, db: DbSession, response: Response) -> TripOut:
    if data.client_id and (existing := trip_by_client_id(db, user, data.client_id)):
        response.status_code = status.HTTP_200_OK
        return TripOut.model_validate(existing)
    fields = data.model_dump(exclude_none=True)
    trip = Trip(owner_id=user.id, **fields)
    db.add(trip)
    db.commit()
    return TripOut.model_validate(trip)


@router.get("/trips/{trip_id}")
def get_trip(trip_id: uuid.UUID, user: CurrentUser, db: DbSession) -> TripOut:
    return TripOut.model_validate(owned_trip(db, user, trip_id))


@router.patch("/trips/{trip_id}")
def update_trip(trip_id: uuid.UUID, data: TripUpdate, user: CurrentUser, db: DbSession) -> TripOut:
    trip = owned_trip(db, user, trip_id)
    changes = data.model_dump(exclude_unset=True)
    if (visibility := changes.pop("visibility", None)) is not None:
        apply_visibility(trip, visibility)
    for name, value in changes.items():
        setattr(trip, name, value)
    db.commit()
    return TripOut.model_validate(trip)


@router.delete("/trips/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trip(trip_id: uuid.UUID, user: CurrentUser, db: DbSession, request: Request) -> None:
    trip = owned_trip(db, user, trip_id)
    paths = entry_photo_paths(db, trip.entries)
    db.delete(trip)
    db.commit()
    remove_files(request.app.state.storage, paths)


@router.get("/trips/{trip_id}/entries")
def list_entries(
    trip_id: uuid.UUID, user: CurrentUser, db: DbSession, limit: Limit = 100, offset: Offset = 0
) -> Page[EntryOut]:
    trip = owned_trip(db, user, trip_id)
    query = select(Entry).where(Entry.trip_id == trip.id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    entries = db.scalars(query.order_by(Entry.taken_at, Entry.id).limit(limit).offset(offset))
    return Page(items=[EntryOut.model_validate(e) for e in entries], total=total)


@router.get("/trips/{trip_id}/tracks")
def list_tracks(
    trip_id: uuid.UUID, user: CurrentUser, db: DbSession, limit: Limit = 100, offset: Offset = 0
) -> Page[TrackOut]:
    trip = owned_trip(db, user, trip_id)
    query = select(GpxTrack).where(GpxTrack.trip_id == trip.id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    tracks = db.scalars(
        query.order_by(GpxTrack.created_at, GpxTrack.id).limit(limit).offset(offset)
    )
    return Page(items=[TrackOut.model_validate(t) for t in tracks], total=total)


@router.post("/trips/{trip_id}/entries", status_code=status.HTTP_201_CREATED)
def create_entry(
    trip_id: uuid.UUID, data: EntryCreate, user: CurrentUser, db: DbSession, response: Response
) -> EntryOut:
    trip = owned_trip(db, user, trip_id)
    if existing := entry_by_client_id(db, trip, data.client_id):
        response.status_code = status.HTTP_200_OK
        return EntryOut.model_validate(existing)
    entry = Entry(trip_id=trip.id, **data.model_dump(exclude_none=True))
    db.add(entry)
    db.commit()
    return EntryOut.model_validate(entry)


@router.patch("/entries/{entry_id}")
def update_entry(
    entry_id: uuid.UUID,
    data: EntryUpdate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
    background: BackgroundTasks,
) -> EntryOut:
    entry = owned_entry(db, user, entry_id)
    where = (entry.lat, entry.lng)
    for name, value in data.model_dump(exclude_unset=True).items():
        setattr(entry, name, value)
    moved = (entry.lat, entry.lng) != where and "weather" not in data.model_fields_set
    if moved:
        entry.weather = None  # weather of the old place: look it up again, as sync does
    db.commit()
    source = request.app.state.conditions
    if moved and entry.lat is not None and source is not None:
        background.add_task(enrich, request.app.state.sessionmaker, source, [entry.id])
    return EntryOut.model_validate(entry)


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(entry_id: uuid.UUID, user: CurrentUser, db: DbSession, request: Request) -> None:
    entry = owned_entry(db, user, entry_id)
    paths = entry_photo_paths(db, [entry])
    db.delete(entry)
    db.commit()
    remove_files(request.app.state.storage, paths)
