"""GPX tracks on the server: the climb, and the elevations a file lacked (Open-Meteo)."""

import logging
from collections.abc import Callable, Iterable, Sequence
from typing import Any, Protocol, runtime_checkable

import httpx2
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import GpxTrack

log = logging.getLogger(__name__)

NOISE_M = 3  # GPS and barometer jitter: smaller changes are not climbing


def climb(elevations: Iterable[float | None]) -> tuple[float | None, float | None]:
    """Total ascent and descent in metres, changes under NOISE_M ignored (hysteresis).

    The same rule as the device (frontend services/gpx/stats.ts), so both agree.
    """
    gain = loss = 0.0
    ref: float | None = None
    for elevation in elevations:
        if elevation is None:
            continue
        if ref is None:
            ref = elevation
        elif elevation - ref >= NOISE_M:
            gain += elevation - ref
            ref = elevation
        elif ref - elevation >= NOISE_M:
            loss += ref - elevation
            ref = elevation
    if ref is None:
        return None, None
    return round(gain), round(loss)


def _place(point: Sequence[float | None]) -> tuple[float, float]:
    """lat and lng are never null (TrackData); the column type allows it for elevation."""
    return float(point[0] or 0), float(point[1] or 0)


@runtime_checkable
class ElevationSource(Protocol):
    def elevations(self, places: Sequence[tuple[float, float]]) -> list[float]: ...


def fill_elevation(
    make_session: Callable[[], Session], source: ElevationSource, track_ids: Iterable[Any]
) -> None:
    """Background task after a sync: elevations the file lacked, then the climb again.

    The file's own elevations stay. updated_at stays too (the server's addition, not an
    edit). A failure leaves the track without them; the next change of it tries again.
    """
    with make_session() as db:
        for track_id in track_ids:
            track = db.get(GpxTrack, track_id)
            if track is None or track.elevation_filled:
                continue
            missing = [i for i, point in enumerate(track.points) if point[2] is None]
            if not missing:
                continue
            try:
                found = source.elevations([_place(track.points[i]) for i in missing])
            except (httpx2.HTTPError, KeyError, ValueError):
                log.warning("Open-Meteo elevation failed for track %s", track.id, exc_info=True)
                continue
            points = [list(point) for point in track.points]
            for i, elevation in zip(missing, found, strict=True):
                points[i][2] = round(elevation, 1)
            gain, loss = climb(point[2] for point in points)
            db.execute(
                update(GpxTrack)
                # only if no sync replaced the points while Open-Meteo answered
                .where(GpxTrack.id == track.id, GpxTrack.updated_at == track.updated_at)
                .values(
                    points=points,
                    elevation_gain_m=gain,
                    elevation_loss_m=loss,
                    elevation_filled=True,
                    updated_at=GpxTrack.updated_at,
                )
            )
        db.commit()
