import inspect
import uuid
from typing import Any

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import Base, make_engine
from app.main import create_app
from app.routers import auth, community, health, photos, reports, sync, trips
from tests.fakes import FakeStorage

Headers = dict[str, str]
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def entry_for(client: TestClient, headers: Headers) -> dict[str, Any]:
    trip = client.post("/api/trips", json={"title": "T"}, headers=headers).json()
    return client.post(
        f"/api/trips/{trip['id']}/entries",
        json={"client_id": str(uuid.uuid4()), "title": "E"},
        headers=headers,
    ).json()


def upload(
    client: TestClient,
    headers: Headers,
    entry_id: str,
    data: bytes = JPEG,
    content_type: str = "image/jpeg",
) -> Any:
    return client.post(
        f"/api/entries/{entry_id}/photos",
        files={"file": ("photo.jpg", data, content_type)},
        data={"width": "1600", "height": "1200"},
        headers=headers,
    )


def test_upload_stores_file_under_the_owner_and_returns_a_signed_url(
    client: TestClient, ala: Headers, storage: FakeStorage
) -> None:
    entry = entry_for(client, ala)

    response = upload(client, ala, entry["id"])

    assert response.status_code == 201, response.text
    photo = response.json()
    (path,) = storage.files
    assert path.endswith(f"/{entry['trip_id']}/{photo['id']}.jpg")
    assert storage.files[path] == (JPEG, "image/jpeg")
    assert photo["url"].startswith("https://storage.test/")
    assert photo["width"] == 1600
    assert "storage_path" not in photo


def test_png_is_accepted_and_stored_with_its_extension(
    client: TestClient, ala: Headers, storage: FakeStorage
) -> None:
    response = upload(client, ala, entry_for(client, ala)["id"], PNG, "image/png")
    assert response.status_code == 201
    assert next(iter(storage.files)).endswith(".png")


@pytest.mark.parametrize(
    ("data", "content_type"),
    [
        (b"%PDF-1.7 not an image", "image/jpeg"),
        (b"GIF89a" + b"\x00" * 16, "image/gif"),
        (JPEG, "application/pdf"),
    ],
)
def test_upload_rejects_files_that_are_not_supported_images(
    client: TestClient, ala: Headers, storage: FakeStorage, data: bytes, content_type: str
) -> None:
    response = upload(client, ala, entry_for(client, ala)["id"], data, content_type)

    assert response.status_code == 415
    assert storage.files == {}


def test_upload_rejects_files_over_the_size_limit(client: TestClient, ala: Headers) -> None:
    too_big = JPEG + b"\x00" * (10 * 1024 * 1024)
    response = upload(client, ala, entry_for(client, ala)["id"], too_big)
    assert response.status_code == 413


def test_other_users_cannot_add_list_or_delete_photos(
    client: TestClient, ala: Headers, bob: Headers
) -> None:
    entry_id = entry_for(client, ala)["id"]
    photo_id = upload(client, ala, entry_id).json()["id"]

    assert upload(client, bob, entry_id).status_code == 404
    assert client.get(f"/api/entries/{entry_id}/photos", headers=bob).status_code == 404
    assert client.delete(f"/api/photos/{photo_id}", headers=bob).status_code == 404


def test_list_and_delete_photos(client: TestClient, ala: Headers, storage: FakeStorage) -> None:
    entry_id = entry_for(client, ala)["id"]
    photo_id = upload(client, ala, entry_id).json()["id"]

    listed = client.get(f"/api/entries/{entry_id}/photos", headers=ala).json()
    assert [p["id"] for p in listed] == [photo_id]
    assert listed[0]["url"]

    assert client.delete(f"/api/photos/{photo_id}", headers=ala).status_code == 204
    assert storage.files == {}
    assert client.get(f"/api/entries/{entry_id}/photos", headers=ala).json() == []


def test_deleting_an_entry_or_trip_removes_photo_files(
    client: TestClient, ala: Headers, storage: FakeStorage
) -> None:
    first, second = entry_for(client, ala), entry_for(client, ala)
    upload(client, ala, first["id"])
    upload(client, ala, second["id"])

    client.delete(f"/api/entries/{first['id']}", headers=ala)
    assert len(storage.files) == 1
    client.delete(f"/api/trips/{second['trip_id']}", headers=ala)
    assert storage.files == {}


def test_upload_without_configured_storage_is_unavailable(settings: Settings) -> None:
    engine = make_engine("sqlite://")
    Base.metadata.create_all(engine)
    with TestClient(create_app(settings, engine=engine, storage=None)) as client:
        token = client.post(
            "/api/auth/register",
            json={"email": "c@example.com", "password": "mech-i-kompas-2026", "display_name": "C"},
        ).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        response = upload(client, headers, entry_for(client, headers)["id"])

    assert response.status_code == 503
    assert response.json()["detail"] == "storage_unavailable"


def test_no_endpoint_blocks_the_event_loop() -> None:
    """Storage (sync httpx) and the database block: an `async def` endpoint would run them on
    the event loop and stall every other request while a photo uploads."""
    modules = (health, auth, trips, photos, sync, community, reports)
    routes = [route for m in modules for route in m.router.routes if isinstance(route, APIRoute)]
    assert len(routes) > 20
    assert [route.path for route in routes if inspect.iscoroutinefunction(route.endpoint)] == []
