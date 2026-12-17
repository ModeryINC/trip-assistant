from collections.abc import Callable, Iterator
from datetime import UTC, datetime
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.config import Settings
from app.main import create_app
from app.services.conditions import Conditions, OpenMeteo
from tests.fakes import FakeStorage
from tests.test_sync import Headers, sync, upsert_entry, upsert_trip

NOW = datetime(2026, 7, 10, 12, tzinfo=UTC)
HOURS = [f"2026-07-01T{h:02}:00" for h in range(24)]


def open_meteo(
    seen: list[httpx2.Request], elevation: Callable[[float], float] = lambda lat: 1346.4
) -> OpenMeteo:
    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        if request.url.path == "/v1/elevation":
            lat = float(request.url.params["latitude"])
            return httpx2.Response(200, json={"elevation": [elevation(lat)]})
        return httpx2.Response(
            200,
            json={
                "hourly": {
                    "time": HOURS,
                    "temperature_2m": [float(h) for h in range(24)],
                    "weather_code": [3] * 24,
                    "wind_speed_10m": [12.5] * 24,
                    "precipitation": [0.0] * 24,
                }
            },
        )

    return OpenMeteo(transport=httpx2.MockTransport(handler), now=lambda: NOW)


def test_recent_weather_comes_from_the_forecast_api_for_that_hour() -> None:
    seen: list[httpx2.Request] = []
    conditions = open_meteo(seen).lookup(49.1, 22.6, datetime(2026, 7, 1, 10, 5, tzinfo=UTC))

    assert conditions == {
        "temperature_c": 10.0,
        "weather_code": 3,
        "wind_kmh": 12.5,
        "precipitation_mm": 0.0,
        "elevation_m": 1346,
        "source": "open-meteo",
    }
    weather, elevation = seen
    assert weather.url.host == "api.open-meteo.com"
    assert weather.url.params["start_date"] == weather.url.params["end_date"] == "2026-07-01"
    assert weather.url.params["timezone"] == "GMT"
    assert elevation.url.params["latitude"] == "49.1"


def test_old_entries_use_the_archive() -> None:
    seen: list[httpx2.Request] = []
    open_meteo(seen).lookup(49.1, 22.6, datetime(2026, 1, 1, 10, tzinfo=UTC))
    assert seen[0].url.host == "archive-api.open-meteo.com"


def test_the_same_place_and_hour_is_asked_once() -> None:
    seen: list[httpx2.Request] = []
    source = open_meteo(seen)
    at = datetime(2026, 7, 1, 10, 5, tzinfo=UTC)
    source.lookup(49.1, 22.6, at)
    source.lookup(49.1, 22.6, at.replace(minute=40))  # the same spot, same hour
    source.lookup(49.1001, 22.6002, at.replace(minute=50))  # a few metres away
    assert [r.url.path for r in seen] == ["/v1/forecast", "/v1/elevation", "/v1/elevation"]


def test_a_nearby_place_gets_its_own_terrain_height() -> None:
    source = open_meteo([], elevation=lambda lat: 1600.0 if lat > 49.1 else 900.0)
    at = datetime(2026, 7, 1, 10, 5, tzinfo=UTC)
    valley = source.lookup(49.1, 22.6, at)
    ridge = source.lookup(49.1049, 22.6, at)  # ~500 m away: the same weather cell
    assert valley and ridge
    assert (valley["elevation_m"], ridge["elevation_m"]) == (900, 1600)


class FakeConditions:
    def __init__(self, fail: bool = False) -> None:
        self.calls: list[tuple[float, float]] = []
        self.fail = fail

    def lookup(self, lat: float, lng: float, at: datetime) -> Conditions | None:
        self.calls.append((lat, lng))
        if self.fail:
            raise httpx2.ConnectError("down")
        return {
            "temperature_c": 14.0,
            "weather_code": 1,
            "elevation_m": 1200,
            "source": "open-meteo",
        }


@pytest.fixture
def conditions() -> FakeConditions:
    return FakeConditions()


@pytest.fixture
def client(
    settings: Settings, engine: Engine, storage: FakeStorage, conditions: FakeConditions
) -> Iterator[TestClient]:
    app = create_app(settings, engine=engine, storage=storage, conditions=conditions)
    with TestClient(app) as client:
        yield client


def entries(client: TestClient, headers: Headers) -> list[dict[str, Any]]:
    (trip,) = client.get("/api/trips", headers=headers).json()["items"]
    return client.get(f"/api/trips/{trip['id']}/entries", headers=headers).json()["items"]


T = "11111111-1111-4111-8111-111111111111"
E = "22222222-2222-4222-8222-222222222222"


def test_a_synced_entry_gets_weather_and_terrain_without_counting_as_an_edit(
    client: TestClient, ala: Headers
) -> None:
    sync(client, ala, upsert_trip(T, "Bieszczady"), upsert_entry(E, T, "Tarnica"))

    (entry,) = entries(client, ala)
    assert entry["weather"]["temperature_c"] == 14.0
    assert entry["altitude"] == 1200  # GPS gave none: the terrain elevation
    assert entry["updated_at"].startswith("2026-07-01T10:05:00")


def test_gps_altitude_is_kept(client: TestClient, ala: Headers) -> None:
    op = upsert_entry(E, T, "Tarnica")
    op["data"]["altitude"] = 1338
    sync(client, ala, upsert_trip(T, "Bieszczady"), op)
    assert entries(client, ala)[0]["altitude"] == 1338


def test_moving_the_pin_looks_the_weather_up_again(
    client: TestClient, ala: Headers, conditions: FakeConditions
) -> None:
    sync(client, ala, upsert_trip(T, "Bieszczady"), upsert_entry(E, T, "Tarnica"))
    same = upsert_entry(E, T, "Tarnica o świcie", at="2026-07-01T11:00:00Z")
    sync(client, ala, same)
    assert len(conditions.calls) == 1  # same place: kept

    moved = upsert_entry(E, T, "Tarnica", at="2026-07-01T12:00:00Z")
    moved["data"]["lat"] = 49.08
    sync(client, ala, moved)
    assert conditions.calls[-1] == (49.08, 22.5)


@pytest.mark.parametrize("conditions", [FakeConditions(fail=True)])
def test_a_failing_weather_service_never_fails_the_sync(client: TestClient, ala: Headers) -> None:
    sync(client, ala, upsert_trip(T, "Bieszczady"), upsert_entry(E, T, "Tarnica"))
    assert entries(client, ala)[0]["weather"] is None


def test_moving_an_entry_through_the_api_looks_the_weather_up_again(
    client: TestClient, ala: Headers, conditions: FakeConditions
) -> None:
    sync(client, ala, upsert_trip(T, "Bieszczady"), upsert_entry(E, T, "Tarnica"))
    (entry,) = entries(client, ala)

    moved = client.patch(
        f"/api/entries/{entry['id']}", json={"lat": 49.2, "lng": 20.0}, headers=ala
    )

    assert moved.status_code == 200, moved.text
    assert conditions.calls[-1] == (49.2, 20.0)
    assert entries(client, ala)[0]["weather"]["temperature_c"] == 14.0
    client.patch(f"/api/entries/{entry['id']}", json={"body": "Mgła"}, headers=ala)
    assert len(conditions.calls) == 2  # same place: kept
