from fastapi import APIRouter, Request
from sqlalchemy.orm import Session

from app.deps import CurrentUser, DbSession
from app.models import Entry, Trip, User
from app.schemas.sync import (
    DeleteEntry,
    DeleteTrip,
    Operation,
    SyncRequest,
    SyncResponse,
    SyncResult,
    UpsertEntry,
    UpsertTrip,
)
from app.services.photos import entry_photo_paths, remove_files
from app.services.trips import apply_visibility, as_utc, entry_by_client_id, trip_by_client_id

router = APIRouter(tags=["sync"])


def _apply(db: Session, user: User, op: Operation, orphans: list[str]) -> SyncResult:
    """Last write wins on the client's updated_at; replaying an operation changes nothing."""
    match op:
        case UpsertTrip():
            trip = trip_by_client_id(db, user, op.client_id)
            if trip and as_utc(trip.updated_at) > op.updated_at:
                return SyncResult(client_id=op.client_id, status="skipped", id=trip.id)
            if trip is None:
                trip = Trip(owner_id=user.id, client_id=op.client_id, title=op.data.title)
                db.add(trip)
            for name, value in op.data.model_dump(exclude={"status", "visibility"}).items():
                setattr(trip, name, value)
            if op.data.status is not None:
                trip.status = op.data.status
            if op.data.visibility is not None:
                apply_visibility(trip, op.data.visibility)
            trip.updated_at = op.updated_at
            db.flush()
            return SyncResult(client_id=op.client_id, status="applied", id=trip.id)
        case DeleteTrip():
            trip = trip_by_client_id(db, user, op.client_id)
            if trip is None:
                return SyncResult(client_id=op.client_id, status="not_found")
            orphans.extend(entry_photo_paths(db, trip.entries))
            db.delete(trip)
            db.flush()
            return SyncResult(client_id=op.client_id, status="applied", id=trip.id)
        case DeleteEntry():
            trip = trip_by_client_id(db, user, op.trip_client_id)
            entry = entry_by_client_id(db, trip, op.client_id) if trip else None
            if entry is None:
                return SyncResult(client_id=op.client_id, status="not_found")
            orphans.extend(entry_photo_paths(db, [entry]))
            db.delete(entry)
            db.flush()
            return SyncResult(client_id=op.client_id, status="applied", id=entry.id)
        case UpsertEntry():
            trip = trip_by_client_id(db, user, op.trip_client_id)
            if trip is None:
                return SyncResult(client_id=op.client_id, status="not_found")
            entry = entry_by_client_id(db, trip, op.client_id)
            if entry and as_utc(entry.updated_at) > op.updated_at:
                return SyncResult(client_id=op.client_id, status="skipped", id=entry.id)
            if entry is None:
                entry = Entry(trip_id=trip.id, client_id=op.client_id, title=op.data.title)
                db.add(entry)
            for name, value in op.data.model_dump(exclude_none=True).items():
                setattr(entry, name, value)
            entry.updated_at = op.updated_at
            db.flush()
            return SyncResult(client_id=op.client_id, status="applied", id=entry.id)


@router.post("/sync")
def sync(data: SyncRequest, user: CurrentUser, db: DbSession, request: Request) -> SyncResponse:
    orphans: list[str] = []
    results = [_apply(db, user, op, orphans) for op in data.operations]
    db.commit()
    remove_files(request.app.state.storage, orphans)
    return SyncResponse(results=results)
