from fastapi import APIRouter, BackgroundTasks, Request
from sqlalchemy.orm import Session

from app.deps import CurrentUser, DbSession
from app.models import Entry, GpxTrack, Trip, User
from app.schemas.sync import (
    DeleteEntry,
    DeleteTrack,
    DeleteTrip,
    Operation,
    SyncRequest,
    SyncResponse,
    SyncResult,
    UpsertEntry,
    UpsertTrack,
    UpsertTrip,
)
from app.services.conditions import enrich
from app.services.photos import entry_photo_paths, remove_files
from app.services.tracks import ElevationSource, fill_elevation
from app.services.trips import (
    apply_visibility,
    as_utc,
    entry_by_client_id,
    track_by_client_id,
    trip_by_client_id,
)

router = APIRouter(tags=["sync"])


def _apply(
    db: Session,
    user: User,
    op: Operation,
    orphans: list[str],
    placed: list[Entry],
    unmeasured: list[GpxTrack],
) -> SyncResult:
    """Last write wins on the client's updated_at, deletes included; replaying an operation
    changes nothing."""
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
            if as_utc(trip.updated_at) > op.updated_at:  # edited after this device deleted it
                return SyncResult(client_id=op.client_id, status="skipped", id=trip.id)
            orphans.extend(entry_photo_paths(db, trip.entries))
            db.delete(trip)
            db.flush()
            return SyncResult(client_id=op.client_id, status="applied", id=trip.id)
        case DeleteEntry():
            trip = trip_by_client_id(db, user, op.trip_client_id)
            entry = entry_by_client_id(db, trip, op.client_id) if trip else None
            if entry is None:
                return SyncResult(client_id=op.client_id, status="not_found")
            if as_utc(entry.updated_at) > op.updated_at:
                return SyncResult(client_id=op.client_id, status="skipped", id=entry.id)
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
            where = (entry.lat, entry.lng)
            # what the device sent, null included (a cleared note or place); but it never
            # has the server's weather, and a missing altitude or time keeps the server's
            kept = {
                name
                for name in ("weather", "altitude", "taken_at")
                if getattr(op.data, name) is None
            }
            for name, value in op.data.model_dump(exclude_unset=True, exclude=kept).items():
                setattr(entry, name, value)
            if (entry.lat, entry.lng) != where:
                entry.weather = None  # weather of the old place: look it up again
                if entry.lat is None and op.data.altitude is None:
                    entry.altitude = None  # no place, no height of it
            entry.updated_at = op.updated_at
            db.flush()
            if entry.weather is None and entry.lat is not None:
                placed.append(entry)
            return SyncResult(client_id=op.client_id, status="applied", id=entry.id)
        case UpsertTrack():
            trip = trip_by_client_id(db, user, op.trip_client_id)
            if trip is None:
                return SyncResult(client_id=op.client_id, status="not_found")
            track = track_by_client_id(db, trip, op.client_id)
            if track and as_utc(track.updated_at) > op.updated_at:
                return SyncResult(client_id=op.client_id, status="skipped", id=track.id)
            data = op.data.model_dump()
            data["points"] = [list(point) for point in op.data.points]
            if track is None:
                track = GpxTrack(trip_id=trip.id, client_id=op.client_id, **data)
                db.add(track)
            elif track.points != data["points"]:
                for name, value in data.items():
                    setattr(track, name, value)
                track.elevation_filled = False  # other points: look them up again
            else:
                track.name = op.data.name  # a rename keeps the server's elevations
            track.updated_at = op.updated_at
            db.flush()
            if not track.elevation_filled and any(p[2] is None for p in track.points):
                unmeasured.append(track)
            return SyncResult(client_id=op.client_id, status="applied", id=track.id)
        case DeleteTrack():
            trip = trip_by_client_id(db, user, op.trip_client_id)
            track = track_by_client_id(db, trip, op.client_id) if trip else None
            if track is None:
                return SyncResult(client_id=op.client_id, status="not_found")
            if as_utc(track.updated_at) > op.updated_at:
                return SyncResult(client_id=op.client_id, status="skipped", id=track.id)
            db.delete(track)
            db.flush()
            return SyncResult(client_id=op.client_id, status="applied", id=track.id)


@router.post("/sync")
def sync(
    data: SyncRequest,
    user: CurrentUser,
    db: DbSession,
    request: Request,
    background: BackgroundTasks,
) -> SyncResponse:
    orphans: list[str] = []
    placed: list[Entry] = []
    unmeasured: list[GpxTrack] = []
    results = [_apply(db, user, op, orphans, placed, unmeasured) for op in data.operations]
    db.commit()
    remove_files(request.app.state.storage, orphans)
    source = request.app.state.conditions
    if source is not None and placed:
        # after the response: a slow weather service never holds a sync
        ids = [entry.id for entry in placed]
        background.add_task(enrich, request.app.state.sessionmaker, source, ids)
    if isinstance(source, ElevationSource) and unmeasured:
        tracks = [track.id for track in unmeasured]
        background.add_task(fill_elevation, request.app.state.sessionmaker, source, tracks)
    return SyncResponse(results=results)
