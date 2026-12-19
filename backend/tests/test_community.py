"""Section 12: shared trips, the Discover feed, profiles and likes, and who may see what."""

import uuid
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.fakes import FakeStorage

Headers = dict[str, str]
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


def trip(client: TestClient, headers: Headers, visibility: str, title: str = "Bieszczady") -> Any:
    made = client.post("/api/trips", json={"title": title}, headers=headers).json()
    return client.patch(
        f"/api/trips/{made['id']}", json={"visibility": visibility}, headers=headers
    ).json()


def entry(client: TestClient, headers: Headers, trip_id: str, **fields: Any) -> Any:
    body = {"client_id": str(uuid.uuid4()), "title": "Tarnica", **fields}
    return client.post(f"/api/trips/{trip_id}/entries", json=body, headers=headers).json()


def photo(client: TestClient, headers: Headers, entry_id: str) -> Any:
    return client.post(
        f"/api/entries/{entry_id}/photos",
        files={"file": ("p.jpg", JPEG, "image/jpeg")},
        data={"width": "1600", "height": "1200"},
        headers=headers,
    ).json()


# --- shared trip ------------------------------------------------------------------------


@pytest.mark.parametrize("visibility", ["link", "public"])
def test_a_shared_trip_opens_without_an_account_with_rounded_places(
    client: TestClient, ala: Headers, visibility: str
) -> None:
    shared = trip(client, ala, visibility)
    weather = {"temperature_c": 9.0, "weather_code": 3, "elevation_m": 1338}
    made = entry(
        client,
        ala,
        shared["id"],
        lat=49.07521,
        lng=22.72617,
        altitude=1346,
        accuracy=8,
        weather=weather,
    )
    photo(client, ala, made["id"])

    response = client.get(f"/api/shared/{shared['share_token']}")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["title"] == "Bieszczady"
    assert body["author"]["display_name"] == "ala"
    assert "email" not in body["author"]
    (seen,) = body["entries"]
    assert (seen["lat"], seen["lng"]) == (49.08, 22.73)  # about 1 km, as the owner chose
    assert "altitude" not in seen and "accuracy" not in seen
    assert seen["weather"] == {"temperature_c": 9.0, "weather_code": 3}  # no exact height
    assert seen["photos"][0]["url"].startswith("https://storage.test/")
    assert "tracks" not in body
    assert body["likes"] == 0 and body["liked"] is False
    assert body["cover_url"] == seen["photos"][0]["url"]


def test_a_private_trip_is_never_shared_even_with_its_old_link(
    client: TestClient, ala: Headers
) -> None:
    shared = trip(client, ala, "link")
    token = shared["share_token"]
    client.patch(f"/api/trips/{shared['id']}", json={"visibility": "private"}, headers=ala)

    assert client.get(f"/api/shared/{token}").status_code == 404
    assert client.get(f"/api/shared/{shared['id']}").status_code == 404  # an id is not a link
    assert client.get("/api/shared/guess").status_code == 404


# --- Discover -------------------------------------------------------------------------


def test_discover_lists_public_trips_only_newest_first_in_pages(
    client: TestClient, ala: Headers, bob: Headers
) -> None:
    trip(client, ala, "private", "Prywatna")
    trip(client, ala, "link", "Z linkiem")
    trip(client, ala, "public", "Tatry")
    trip(client, bob, "public", "Pieniny")

    first = client.get("/api/discover", params={"limit": 1}).json()
    rest = client.get("/api/discover", params={"limit": 1, "offset": 1}).json()

    assert first["total"] == 2
    assert [t["title"] for t in first["items"] + rest["items"]] == ["Pieniny", "Tatry"]
    assert first["items"][0]["author"]["display_name"] == "bob"
    assert first["items"][0]["share_token"]


# --- profiles -------------------------------------------------------------------------


def test_a_profile_shows_name_bio_avatar_and_public_trips_only(
    client: TestClient, ala: Headers, storage: FakeStorage
) -> None:
    me = client.patch("/api/me", json={"display_name": "Ala", "bio": "Góry"}, headers=ala)
    assert me.status_code == 200, me.text
    avatar = client.put(
        "/api/me/avatar", files={"file": ("a.jpg", JPEG, "image/jpeg")}, headers=ala
    )
    assert avatar.status_code == 200, avatar.text
    assert avatar.json()["avatar_url"].startswith("https://storage.test/")
    trip(client, ala, "public", "Tatry")
    trip(client, ala, "link", "Z linkiem")
    trip(client, ala, "private", "Prywatna")

    profile = client.get(f"/api/users/{me.json()['id']}").json()

    assert (profile["display_name"], profile["bio"]) == ("Ala", "Góry")
    assert profile["avatar_url"].startswith("https://storage.test/")
    assert [t["title"] for t in profile["trips"]] == ["Tatry"]
    assert "email" not in profile

    old = next(iter(storage.files))
    client.put("/api/me/avatar", files={"file": ("b.jpg", JPEG, "image/jpeg")}, headers=ala)
    assert old not in storage.files  # the replaced avatar is deleted
    assert client.delete("/api/me/avatar", headers=ala).status_code == 204
    assert client.get("/api/me", headers=ala).json()["avatar_url"] is None
    assert not storage.files


def test_an_avatar_must_be_an_image(client: TestClient, ala: Headers) -> None:
    svg = client.put(
        "/api/me/avatar", files={"file": ("a.svg", b"<svg/>", "image/svg+xml")}, headers=ala
    )
    assert svg.status_code == 415


def test_profile_fields_are_checked(client: TestClient, ala: Headers) -> None:
    assert client.patch("/api/me", json={"display_name": " "}, headers=ala).status_code == 422
    assert client.patch("/api/me", json={"bio": "x" * 501}, headers=ala).status_code == 422
    assert client.get(f"/api/users/{uuid.uuid4()}").status_code == 404


# --- likes ----------------------------------------------------------------------------


def test_likes_need_an_account_count_once_and_can_be_taken_back(
    client: TestClient, ala: Headers, bob: Headers
) -> None:
    token = trip(client, ala, "public")["share_token"]
    like = f"/api/shared/{token}/like"

    assert client.put(like).status_code == 401
    assert client.put(like, headers=bob).json() == {"likes": 1, "liked": True}
    assert client.put(like, headers=bob).json() == {"likes": 1, "liked": True}  # idempotent
    assert client.get(f"/api/shared/{token}", headers=bob).json()["liked"] is True
    assert client.get(f"/api/shared/{token}").json()["liked"] is False  # nobody signed in
    assert client.delete(like, headers=bob).json() == {"likes": 0, "liked": False}
    assert client.delete(like, headers=bob).json() == {"likes": 0, "liked": False}


def test_a_private_trip_cannot_be_liked(client: TestClient, ala: Headers, bob: Headers) -> None:
    shared = trip(client, ala, "link")
    token = shared["share_token"]
    client.patch(f"/api/trips/{shared['id']}", json={"visibility": "private"}, headers=ala)
    assert client.put(f"/api/shared/{token}/like", headers=bob).status_code == 404
