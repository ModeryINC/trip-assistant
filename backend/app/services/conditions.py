"""Weather at the time of an entry and the terrain elevation at its place, from Open-Meteo.

Open-Meteo's free API is for non-commercial use, data under CC BY 4.0: the app shows
"Weather data by Open-Meteo.com" next to them. Limits are per IP (10,000 calls a day),
so answers are cached by place (about 1 km) and hour.
"""

import logging
from collections import OrderedDict
from collections.abc import Callable, Iterable, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

import httpx2
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import Entry

log = logging.getLogger(__name__)

FORECAST = "https://api.open-meteo.com/v1/forecast"  # covers the past ~3 months
ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"  # older entries
ELEVATION = "https://api.open-meteo.com/v1/elevation"
HOURLY = "temperature_2m,weather_code,wind_speed_10m,precipitation"
RECENT = timedelta(days=60)
CACHE_SIZE = 1024
ELEVATION_BATCH = 100

Conditions = dict[str, Any]


class ConditionsSource(Protocol):
    def lookup(self, lat: float, lng: float, at: datetime) -> Conditions | None: ...


class OpenMeteo:
    def __init__(
        self,
        *,
        transport: httpx2.BaseTransport | None = None,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self.client = httpx2.Client(timeout=10, transport=transport)
        self.now = now
        # weather is the same across a ~1 km cell within the hour; terrain height is not
        self.cache: OrderedDict[tuple[float, float, str], Conditions] = OrderedDict()
        self.heights: OrderedDict[tuple[float, float], Conditions] = OrderedDict()

    def lookup(self, lat: float, lng: float, at: datetime) -> Conditions | None:
        hour = at.astimezone(UTC).strftime("%Y-%m-%dT%H:00")
        key = (round(lat, 2), round(lng, 2), hour)
        if key in self.cache:
            self.cache.move_to_end(key)
            weather = self.cache[key]
        else:
            weather = self._weather(lat, lng, at, hour)
            self.cache[key] = weather
            if len(self.cache) > CACHE_SIZE:
                self.cache.popitem(last=False)
        spot = (round(lat, 5), round(lng, 5))  # about a metre
        if spot in self.heights:
            self.heights.move_to_end(spot)
        else:
            self.heights[spot] = self._elevation(lat, lng)
            if len(self.heights) > CACHE_SIZE:
                self.heights.popitem(last=False)
        conditions = {**weather, **self.heights[spot]}
        if not conditions:
            return None
        return {**conditions, "source": "open-meteo"}

    def _weather(self, lat: float, lng: float, at: datetime, hour: str) -> Conditions:
        day = hour[:10]
        url = FORECAST if self.now() - at <= RECENT else ARCHIVE
        params: dict[str, str | float] = {
            "latitude": lat,
            "longitude": lng,
            "hourly": HOURLY,
            "start_date": day,
            "end_date": day,
            "timezone": "GMT",
        }
        response = self.client.get(url, params=params)
        response.raise_for_status()
        hourly = response.json()["hourly"]
        if hour not in hourly["time"]:
            return {}
        i = hourly["time"].index(hour)
        return {
            "temperature_c": hourly["temperature_2m"][i],
            "weather_code": hourly["weather_code"][i],
            "wind_kmh": hourly["wind_speed_10m"][i],
            "precipitation_mm": hourly["precipitation"][i],
        }

    def elevations(self, places: Sequence[tuple[float, float]]) -> list[float]:
        """Terrain elevation of many places (a GPX track): up to 100 per call, the API's limit."""
        found: list[float] = []
        for start in range(0, len(places), ELEVATION_BATCH):
            batch = places[start : start + ELEVATION_BATCH]
            params = {
                "latitude": ",".join(f"{lat:.5f}" for lat, _ in batch),
                "longitude": ",".join(f"{lng:.5f}" for _, lng in batch),
            }
            response = self.client.get(ELEVATION, params=params)
            response.raise_for_status()
            values = response.json()["elevation"]
            if len(values) != len(batch):
                raise ValueError("Open-Meteo answered for other places")
            found.extend(float(value) for value in values)
        return found

    def _elevation(self, lat: float, lng: float) -> Conditions:
        response = self.client.get(ELEVATION, params={"latitude": lat, "longitude": lng})
        response.raise_for_status()
        (elevation,) = response.json()["elevation"]
        return {"elevation_m": round(elevation)}


def enrich(
    make_session: Callable[[], Session], source: ConditionsSource, entry_ids: Iterable[Any]
) -> None:
    """Background task after a sync: fill weather (and the altitude GPS did not give).

    updated_at stays as it is: this is the server's addition, not an edit, and must not win
    over a change the person made offline before it. A failure leaves the entry as it was;
    the next change of its position tries again.
    """
    with make_session() as db:
        for entry_id in entry_ids:
            entry = db.get(Entry, entry_id)
            if entry is None or entry.weather is not None:
                continue
            if entry.lat is None or entry.lng is None:
                continue
            try:
                conditions = source.lookup(entry.lat, entry.lng, entry.taken_at)
            except (httpx2.HTTPError, KeyError, ValueError):
                log.warning("Open-Meteo lookup failed for entry %s", entry.id, exc_info=True)
                continue
            if conditions is None:
                continue
            altitude = entry.altitude
            if altitude is None:
                altitude = conditions.get("elevation_m")
            db.execute(
                update(Entry)
                # only if nobody changed the entry while Open-Meteo answered
                .where(Entry.id == entry.id, Entry.updated_at == entry.updated_at)
                .values(weather=conditions, altitude=altitude, updated_at=Entry.updated_at)
            )
        db.commit()
