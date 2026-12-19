import uuid
from datetime import timedelta
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import sessionmaker

from app.models import GpxTrack
from app.services.conditions import OpenMeteo
from app.services.tracks import climb, fill_elevation
from tests.test_sync import Headers, sync, upsert_trip

POINTS = [[49.0, 22.5, 600.0, 1751360400], [49.01, 22.51, 640.0, None], [49.02, 22.52, None, None]]


def upsert_track(
    client_id: str, trip_client_id: str, at: str = "2026-07-01T10:10:00Z", **data: Any
) -> dict[str, Any]:
    return {
        "op": "upsert_track",
        "client_id": client_id,
        "trip_client_id": trip_client_id,
        "updated_at": at,
        "data": {
            "name": "Dzień 1",
            "points": POINTS,
            "distance_m": 2650.5,
            "elevation_gain_m": 40,
            "elevation_loss_m": 0,
            **data,
        },
    }


def test_a_track_syncs_lists_renames_and_deletes(client: TestClient, ala: Headers) -> None:
    trip, track = str(uuid.uuid4()), str(uuid.uuid4())
    (made, sent) = sync(client, ala, upsert_trip(trip, "Bieszczady"), upsert_track(track, trip))
    assert sent["status"] == "applied"

    listed = client.get(f"/api/trips/{made['id']}/tracks", headers=ala).json()
    assert listed["total"] == 1
    item = listed["items"][0]
    assert item["client_id"] == track
    assert item["points"] == POINTS
    assert item["distance_m"] == 2650.5
    assert item["elevation_filled"] is False

    stale = sync(client, ala, upsert_track(track, trip, "2026-07-01T09:00:00Z", name="Stara"))
    assert stale[0]["status"] == "skipped"
    sync(client, ala, upsert_track(track, trip, "2026-07-02T10:00:00Z", name="Tarnica"))
    assert (
        client.get(f"/api/trips/{made['id']}/tracks", headers=ala).json()["items"][0]["name"]
        == "Tarnica"
    )

    gone = sync(
        client,
        ala,
        {
            "op": "delete_track",
            "client_id": track,
            "trip_client_id": trip,
            "updated_at": "2026-07-03T10:00:00Z",
        },
    )
    assert gone[0]["status"] == "applied"
    assert client.get(f"/api/trips/{made['id']}/tracks", headers=ala).json()["total"] == 0


def test_tracks_are_private_and_validated(client: TestClient, ala: Headers, bob: Headers) -> None:
    trip = str(uuid.uuid4())
    (made,) = sync(client, ala, upsert_trip(trip, "Tatry"))
    assert client.get(f"/api/trips/{made['id']}/tracks", headers=bob).status_code == 404

    response = client.post(
        "/api/sync",
        json={"operations": [upsert_track(str(uuid.uuid4()), trip, points=[[95, 0, None, None]])]},
        headers=ala,
    )
    assert response.status_code == 422
    unknown_trip = sync(client, ala, upsert_track(str(uuid.uuid4()), str(uuid.uuid4())))
    assert unknown_trip[0]["status"] == "not_found"


@pytest.mark.parametrize(
    ("elevations", "gain", "loss"),
    [
        ([100, 101, 102, 101, 103, 150, 140], 50, 10),  # under 3 m of noise is not climbing
        ([None, 100, None, 120], 20, 0),
        ([None, None], None, None),
    ],
)
def test_climb_ignores_noise(
    elevations: list[float | None], gain: float | None, loss: float | None
) -> None:
    assert climb(elevations) == (gain, loss)


class Elevations:
    """Open-Meteo's elevation API, as httpx2 sees it."""

    def __init__(self) -> None:
        self.calls: list[int] = []

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        lats = request.url.params["latitude"].split(",")
        self.calls.append(len(lats))
        return httpx2.Response(200, json={"elevation": [1000.0 + i for i in range(len(lats))]})


def test_missing_elevations_come_from_open_meteo(engine: Engine) -> None:
    make_session = sessionmaker(engine)
    with make_session() as db:
        from app.models import Trip, User

        user = User(email="a@example.com", password_hash="x", display_name="A")
        db.add(user)
        db.flush()
        trip = Trip(owner_id=user.id, title="T")
        db.add(trip)
        db.flush()
        points: list[list[float | None]] = [[49 + i / 1000, 22.5, None, None] for i in range(150)]
        points[0][2] = 500.0  # the file's own elevation stays
        track = GpxTrack(
            trip_id=trip.id, client_id=uuid.uuid4(), name="D", points=points, distance_m=1
        )
        db.add(track)
        db.commit()
        track_id, updated = track.id, track.updated_at

    api = Elevations()
    fill_elevation(make_session, OpenMeteo(transport=httpx2.MockTransport(api)), [track_id])

    with make_session() as db:
        filled = db.get(GpxTrack, track_id)
        assert filled is not None
        assert filled.elevation_filled is True
        assert filled.points[0][2] == 500.0
        assert filled.points[1][2] == 1000.0  # the first place looked up
        assert all(p[2] is not None for p in filled.points)
        assert filled.elevation_gain_m is not None
        assert filled.updated_at == updated  # the server's addition, not an edit
    assert api.calls == [100, 49]  # the 149 missing, at most 100 places per call


def test_elevations_for_old_points_never_overwrite_newer_ones(engine: Engine) -> None:
    make_session = sessionmaker(engine)
    with make_session() as db:
        from app.models import Trip, User

        user = User(email="a@example.com", password_hash="x", display_name="A")
        db.add(user)
        db.flush()
        trip = Trip(owner_id=user.id, title="T")
        db.add(trip)
        db.flush()
        track = GpxTrack(
            trip_id=trip.id, client_id=uuid.uuid4(), name="D", points=POINTS, distance_m=1
        )
        db.add(track)
        db.commit()
        track_id = track.id
    corrected = [[49.5, 22.0, 700.0, None], [49.6, 22.1, 720.0, None]]

    class Slow:
        """A sync replaces the points while Open-Meteo is still answering."""

        def elevations(self, places: list[tuple[float, float]]) -> list[float]:
            with make_session() as other:
                newer = other.get(GpxTrack, track_id)
                assert newer is not None
                newer.points = corrected
                newer.updated_at = newer.updated_at + timedelta(minutes=1)
                other.commit()
            return [1.0 for _ in places]

    fill_elevation(make_session, Slow(), [track_id])  # type: ignore[arg-type]

    with make_session() as db:
        kept = db.get(GpxTrack, track_id)
        assert kept is not None
        assert kept.points == corrected
        assert kept.elevation_filled is False
