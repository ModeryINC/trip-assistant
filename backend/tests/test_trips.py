import uuid
from typing import Any

from fastapi.testclient import TestClient

Headers = dict[str, str]


def create_trip(client: TestClient, headers: Headers, title: str = "Bieszczady") -> dict[str, Any]:
    response = client.post("/api/trips", json={"title": title}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def create_entry(
    client: TestClient, headers: Headers, trip_id: str, **fields: Any
) -> dict[str, Any]:
    body = {"client_id": str(uuid.uuid4()), "title": "Połonina", "lat": 49.08, "lng": 22.56}
    response = client.post(f"/api/trips/{trip_id}/entries", json=body | fields, headers=headers)
    assert response.status_code in (200, 201), response.text
    return response.json()


def test_trips_require_authentication(client: TestClient) -> None:
    assert client.get("/api/trips").status_code == 401


def test_new_trip_is_private_active_and_listed_only_for_its_owner(
    client: TestClient, ala: Headers, bob: Headers
) -> None:
    trip = create_trip(client, ala)
    create_trip(client, bob, "Tatry")

    assert trip["visibility"] == "private"
    assert trip["status"] == "active"
    page = client.get("/api/trips", headers=ala).json()
    assert [t["title"] for t in page["items"]] == ["Bieszczady"]
    assert page["total"] == 1


def test_trip_list_is_paginated_newest_first(client: TestClient, ala: Headers) -> None:
    for title in ("A", "B", "C"):
        create_trip(client, ala, title)

    first = client.get("/api/trips?limit=2", headers=ala).json()
    second = client.get("/api/trips?limit=2&offset=2", headers=ala).json()

    assert [t["title"] for t in first["items"]] == ["C", "B"]
    assert [t["title"] for t in second["items"]] == ["A"]
    assert first["total"] == 3


def test_someone_elses_trip_is_not_found(client: TestClient, ala: Headers, bob: Headers) -> None:
    trip_id = create_trip(client, ala)["id"]

    assert client.get(f"/api/trips/{trip_id}", headers=bob).status_code == 404
    assert (
        client.patch(f"/api/trips/{trip_id}", json={"title": "x"}, headers=bob).status_code == 404
    )
    assert client.delete(f"/api/trips/{trip_id}", headers=bob).status_code == 404
    assert client.get(f"/api/trips/{trip_id}/entries", headers=bob).status_code == 404
    assert (
        client.post(
            f"/api/trips/{trip_id}/entries",
            json={"client_id": str(uuid.uuid4()), "title": "x"},
            headers=bob,
        ).status_code
        == 404
    )


def test_sharing_by_link_creates_a_token_and_private_revokes_it(
    client: TestClient, ala: Headers
) -> None:
    trip_id = create_trip(client, ala)["id"]

    shared = client.patch(f"/api/trips/{trip_id}", json={"visibility": "link"}, headers=ala).json()
    private = client.patch(
        f"/api/trips/{trip_id}", json={"visibility": "private"}, headers=ala
    ).json()

    assert len(shared["share_token"]) >= 16
    assert private["share_token"] is None


def test_finish_trip(client: TestClient, ala: Headers) -> None:
    trip_id = create_trip(client, ala)["id"]
    response = client.patch(f"/api/trips/{trip_id}", json={"status": "finished"}, headers=ala)
    assert response.json()["status"] == "finished"


def test_entries_form_a_timeline_ordered_by_time(client: TestClient, ala: Headers) -> None:
    trip_id = create_trip(client, ala)["id"]
    create_entry(client, ala, trip_id, title="Później", taken_at="2026-07-02T10:00:00Z")
    create_entry(
        client, ala, trip_id, title="Wcześniej", taken_at="2026-07-01T08:00:00Z", tags=["las"]
    )

    page = client.get(f"/api/trips/{trip_id}/entries", headers=ala).json()

    assert [e["title"] for e in page["items"]] == ["Wcześniej", "Później"]
    assert page["items"][0]["tags"] == ["las"]


def test_repeating_an_entry_with_the_same_client_id_does_not_duplicate_it(
    client: TestClient, ala: Headers
) -> None:
    trip_id = create_trip(client, ala)["id"]
    client_id = str(uuid.uuid4())

    first = create_entry(client, ala, trip_id, client_id=client_id)
    again = create_entry(client, ala, trip_id, client_id=client_id)

    assert first["id"] == again["id"]
    assert client.get(f"/api/trips/{trip_id}/entries", headers=ala).json()["total"] == 1


def test_entry_coordinates_are_validated(client: TestClient, ala: Headers) -> None:
    trip_id = create_trip(client, ala)["id"]
    response = client.post(
        f"/api/trips/{trip_id}/entries",
        json={"client_id": str(uuid.uuid4()), "title": "x", "lat": 91, "lng": 0},
        headers=ala,
    )
    assert response.status_code == 422


def test_update_and_delete_entry_only_for_owner(
    client: TestClient, ala: Headers, bob: Headers
) -> None:
    trip_id = create_trip(client, ala)["id"]
    entry_id = create_entry(client, ala, trip_id)["id"]

    assert (
        client.patch(f"/api/entries/{entry_id}", json={"title": "x"}, headers=bob).status_code
        == 404
    )
    updated = client.patch(f"/api/entries/{entry_id}", json={"body": "Mgła"}, headers=ala)
    assert updated.json()["body"] == "Mgła"
    assert client.delete(f"/api/entries/{entry_id}", headers=bob).status_code == 404
    assert client.delete(f"/api/entries/{entry_id}", headers=ala).status_code == 204
    assert client.get(f"/api/trips/{trip_id}/entries", headers=ala).json()["total"] == 0


def test_deleting_a_trip_deletes_its_entries(client: TestClient, ala: Headers) -> None:
    trip_id = create_trip(client, ala)["id"]
    create_entry(client, ala, trip_id)

    assert client.delete(f"/api/trips/{trip_id}", headers=ala).status_code == 204
    assert client.get(f"/api/trips/{trip_id}", headers=ala).status_code == 404


def test_a_required_field_cannot_be_cleared(client: TestClient, ala: Headers) -> None:
    trip_id = create_trip(client, ala)["id"]
    entry_id = create_entry(client, ala, trip_id)["id"]

    for field in ("title", "status", "visibility"):
        cleared = client.patch(f"/api/trips/{trip_id}", json={field: None}, headers=ala)
        assert cleared.status_code == 422, (field, cleared.text)
    for field in ("title", "tags", "taken_at"):
        cleared = client.patch(f"/api/entries/{entry_id}", json={field: None}, headers=ala)
        assert cleared.status_code == 422, (field, cleared.text)
    kept = client.patch(f"/api/trips/{trip_id}", json={"description": None}, headers=ala)
    assert kept.status_code == 200
