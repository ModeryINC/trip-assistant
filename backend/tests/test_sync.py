import uuid
from typing import Any

from fastapi.testclient import TestClient

Headers = dict[str, str]


def sync(client: TestClient, headers: Headers, *operations: dict[str, Any]) -> list[dict[str, Any]]:
    response = client.post("/api/sync", json={"operations": list(operations)}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["results"]


def upsert_trip(client_id: str, title: str, at: str = "2026-07-01T10:00:00Z") -> dict[str, Any]:
    return {"op": "upsert_trip", "client_id": client_id, "updated_at": at, "data": {"title": title}}


def upsert_entry(
    client_id: str, trip_client_id: str, title: str, at: str = "2026-07-01T10:05:00Z"
) -> dict[str, Any]:
    return {
        "op": "upsert_entry",
        "client_id": client_id,
        "trip_client_id": trip_client_id,
        "updated_at": at,
        "data": {"title": title, "lat": 49.1, "lng": 22.5, "taken_at": at},
    }


def test_offline_batch_creates_trip_and_entry_and_is_idempotent(
    client: TestClient, ala: Headers
) -> None:
    trip, entry = str(uuid.uuid4()), str(uuid.uuid4())
    batch = (upsert_trip(trip, "Bieszczady"), upsert_entry(entry, trip, "Tarnica"))

    first = sync(client, ala, *batch)
    again = sync(client, ala, *batch)

    assert [r["status"] for r in first] == ["applied", "applied"]
    assert [r["id"] for r in again] == [r["id"] for r in first]
    trips = client.get("/api/trips", headers=ala).json()
    assert trips["total"] == 1
    entries = client.get(f"/api/trips/{first[0]['id']}/entries", headers=ala).json()
    assert entries["total"] == 1


def test_last_write_wins_by_updated_at(client: TestClient, ala: Headers) -> None:
    trip = str(uuid.uuid4())
    sync(client, ala, upsert_trip(trip, "Nowsza", "2026-07-02T10:00:00Z"))

    stale = sync(client, ala, upsert_trip(trip, "Starsza", "2026-07-01T10:00:00Z"))
    newer = sync(client, ala, upsert_trip(trip, "Najnowsza", "2026-07-03T10:00:00Z"))

    assert stale[0]["status"] == "skipped"
    assert newer[0]["status"] == "applied"
    assert client.get("/api/trips", headers=ala).json()["items"][0]["title"] == "Najnowsza"


def test_delete_operations(client: TestClient, ala: Headers) -> None:
    trip, entry = str(uuid.uuid4()), str(uuid.uuid4())
    sync(client, ala, upsert_trip(trip, "T"), upsert_entry(entry, trip, "E"))

    results = sync(
        client,
        ala,
        {
            "op": "delete_entry",
            "client_id": entry,
            "trip_client_id": trip,
            "updated_at": "2026-07-04T00:00:00Z",
        },
        {
            "op": "delete_entry",
            "client_id": str(uuid.uuid4()),
            "trip_client_id": trip,
            "updated_at": "2026-07-04T00:00:00Z",
        },
        {"op": "delete_trip", "client_id": trip, "updated_at": "2026-07-04T00:00:00Z"},
    )

    assert [r["status"] for r in results] == ["applied", "not_found", "applied"]
    assert client.get("/api/trips", headers=ala).json()["total"] == 0


def test_sync_cannot_reach_another_users_trip(
    client: TestClient, ala: Headers, bob: Headers
) -> None:
    trip = str(uuid.uuid4())
    sync(client, ala, upsert_trip(trip, "Ali"))

    results = sync(client, bob, upsert_entry(str(uuid.uuid4()), trip, "Intruz"))

    assert results[0]["status"] == "not_found"


def test_entry_for_unknown_trip_is_reported_not_found(client: TestClient, ala: Headers) -> None:
    results = sync(client, ala, upsert_entry(str(uuid.uuid4()), str(uuid.uuid4()), "X"))
    assert results[0]["status"] == "not_found"


def test_batch_size_is_limited(client: TestClient, ala: Headers) -> None:
    operations = [upsert_trip(str(uuid.uuid4()), "T") for _ in range(201)]
    response = client.post("/api/sync", json={"operations": operations}, headers=ala)
    assert response.status_code == 422


def test_upsert_trip_carries_status_and_visibility(client: TestClient, ala: Headers) -> None:
    trip = str(uuid.uuid4())
    op = upsert_trip(trip, "Bieszczady", "2026-07-02T10:00:00Z")
    op["data"] |= {"status": "finished", "visibility": "link"}
    sync(client, ala, op)

    stored = client.get("/api/trips", headers=ala).json()["items"][0]
    assert stored["status"] == "finished"
    assert stored["visibility"] == "link"
    assert stored["share_token"]  # a link to share was made, as with PATCH

    # without the fields (an older client) both stay as they are
    sync(client, ala, upsert_trip(trip, "Bieszczady 2026", "2026-07-03T10:00:00Z"))
    stored = client.get("/api/trips", headers=ala).json()["items"][0]
    assert (stored["title"], stored["status"], stored["visibility"]) == (
        "Bieszczady 2026",
        "finished",
        "link",
    )


def test_clearing_an_entry_field_offline_reaches_the_server(
    client: TestClient, ala: Headers
) -> None:
    trip, entry = str(uuid.uuid4()), str(uuid.uuid4())
    first = upsert_entry(entry, trip, "Tarnica")
    first["data"] |= {"body": "Notatka", "accuracy": 8, "altitude": 1346}
    sync(client, ala, upsert_trip(trip, "Bieszczady"), first)

    cleared = upsert_entry(entry, trip, "Tarnica", "2026-07-01T11:00:00Z")
    cleared["data"] |= {"body": None, "lat": None, "lng": None, "accuracy": None}
    cleared["data"] |= {"altitude": None, "weather": None}
    (result,) = sync(client, ala, cleared)

    assert result["status"] == "applied"
    trip_id = client.get("/api/trips", headers=ala).json()["items"][0]["id"]
    (stored,) = client.get(f"/api/trips/{trip_id}/entries", headers=ala).json()["items"]
    assert stored["body"] is None
    assert (stored["lat"], stored["lng"], stored["accuracy"]) == (None, None, None)
    assert stored["altitude"] is None  # the place is gone, and its height with it


def test_an_entry_without_altitude_keeps_the_one_the_server_found(
    client: TestClient, ala: Headers
) -> None:
    trip, entry = str(uuid.uuid4()), str(uuid.uuid4())
    first = upsert_entry(entry, trip, "Tarnica")
    first["data"] |= {"altitude": 1346}
    sync(client, ala, upsert_trip(trip, "Bieszczady"), first)

    renamed = upsert_entry(entry, trip, "Tarnica, szczyt", "2026-07-01T11:00:00Z")
    renamed["data"] |= {"altitude": None, "taken_at": None}
    sync(client, ala, renamed)

    trip_id = client.get("/api/trips", headers=ala).json()["items"][0]["id"]
    (stored,) = client.get(f"/api/trips/{trip_id}/entries", headers=ala).json()["items"]
    assert (stored["title"], stored["altitude"]) == ("Tarnica, szczyt", 1346)


def test_a_delete_older_than_the_last_edit_is_skipped(client: TestClient, ala: Headers) -> None:
    trip, entry, track = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    points = [[49.1, 22.5, None, None], [49.2, 22.6, None, None]]
    edited = "2026-07-01T11:00:00Z"
    sync(
        client,
        ala,
        upsert_trip(trip, "Bieszczady", edited),
        upsert_entry(entry, trip, "Tarnica", edited),
        {
            "op": "upsert_track",
            "client_id": track,
            "trip_client_id": trip,
            "updated_at": edited,
            "data": {"name": "Dzień 1", "points": points, "distance_m": 1000},
        },
    )
    before = "2026-07-01T10:00:00Z"  # deleted offline before the edit above
    ids = {"trip_client_id": trip, "updated_at": before}

    results = sync(
        client,
        ala,
        {"op": "delete_entry", "client_id": entry, **ids},
        {"op": "delete_track", "client_id": track, **ids},
        {"op": "delete_trip", "client_id": trip, "updated_at": before},
    )

    assert [r["status"] for r in results] == ["skipped", "skipped", "skipped"]
    assert client.get("/api/trips", headers=ala).json()["total"] == 1
