"""Section 13: AI reports — the quota bucket, what the model is told, drafts and sharing."""

import json
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings
from app.main import create_app
from app.models import User
from app.routers import reports
from app.schemas.reports import Section, Story
from app.services import ai
from tests.fakes import FakeStorage

Headers = dict[str, str]
NOW = datetime(2026, 7, 3, 12, tzinfo=UTC)


class FakeWriter:
    model = "fake-model"

    def __init__(self) -> None:
        self.calls: list[tuple[str, str]] = []
        self.fail = False

    def write(self, instructions: str, facts: str) -> Story:
        self.calls.append((instructions, facts))
        if self.fail:
            raise ai.AiFailed("down")
        n = len(self.calls)
        return Story(
            title=f"Bieszczady {n}",
            sections=[Section(heading=f"Dzień {i + 1} ({n})", body="Szliśmy.") for i in range(3)],
        )


class Clock:
    def __init__(self) -> None:
        self.now = NOW

    def __call__(self) -> datetime:
        return self.now


@pytest.fixture
def writer() -> FakeWriter:
    return FakeWriter()


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    clock = Clock()
    monkeypatch.setattr(reports, "utcnow", clock)
    return clock


@pytest.fixture
def client(
    settings: Settings, engine: Engine, storage: FakeStorage, writer: FakeWriter, clock: Clock
) -> Iterator[TestClient]:
    with TestClient(create_app(settings, engine=engine, storage=storage, writer=writer)) as client:
        yield client


def trip(client: TestClient, headers: Headers, **fields: Any) -> Any:
    return client.post("/api/trips", json={"title": "Bieszczady", **fields}, headers=headers).json()


def entry(client: TestClient, headers: Headers, trip_id: str, **fields: Any) -> Any:
    body = {"client_id": str(uuid.uuid4()), "title": "Tarnica", **fields}
    return client.post(f"/api/trips/{trip_id}/entries", json=body, headers=headers).json()


def generate(client: TestClient, headers: Headers, trip_id: str, **body: Any) -> Any:
    return client.post(f"/api/trips/{trip_id}/report", json=body, headers=headers)


# --- generating ---------------------------------------------------------------------------


def test_a_report_is_written_from_the_notes_and_kept(
    client: TestClient, ala: Headers, writer: FakeWriter
) -> None:
    made = trip(client, ala, description="Pętla przez połoniny")
    entry(
        client,
        ala,
        made["id"],
        body="Mgła do południa.",
        lat=49.07521,
        lng=22.72617,
        altitude=1346,
        tags=["szczyt"],
    )

    response = generate(client, ala, made["id"], language="en")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["report"]["title"] == "Bieszczady 1"
    assert body["report"]["status"] == "draft"
    assert body["report"]["model"] == "fake-model"
    assert body["quota"] == {"tokens": 11, "capacity": 12, "next_token_in": 7201}
    instructions, facts = writer.calls[0]
    assert "English" in instructions
    assert "never invent" in instructions
    for fact in ("Bieszczady", "Pętla przez połoniny", "Tarnica", "Mgła do południa.", "1346 m"):
        assert fact in facts
    assert "49.07" not in facts  # exact places stay out
    assert "szczyt" in facts
    assert client.get(f"/api/trips/{made['id']}/report", headers=ala).json() == body["report"]


def test_no_report_yet_is_a_404_and_nobody_else_sees_or_writes_one(
    client: TestClient, ala: Headers, bob: Headers, writer: FakeWriter
) -> None:
    made = trip(client, ala)
    assert client.get(f"/api/trips/{made['id']}/report", headers=ala).status_code == 404
    generate(client, ala, made["id"])

    assert client.get(f"/api/trips/{made['id']}/report", headers=bob).status_code == 404
    assert generate(client, bob, made["id"]).status_code == 404
    assert len(writer.calls) == 1


def test_without_a_configured_model_the_server_says_so(
    settings: Settings, engine: Engine, storage: FakeStorage, ala: Headers, client: TestClient
) -> None:
    made = trip(client, ala)
    with TestClient(create_app(settings, engine=engine, storage=storage)) as plain:
        response = plain.post(f"/api/trips/{made['id']}/report", json={}, headers=ala)
    assert response.status_code == 503
    assert response.json()["detail"] == "ai_unavailable"


def test_a_provider_failure_gives_the_report_back(
    client: TestClient, ala: Headers, writer: FakeWriter
) -> None:
    made = trip(client, ala)
    writer.fail = True

    response = generate(client, ala, made["id"])

    assert response.status_code == 502
    assert response.json()["detail"] == "ai_failed"
    assert client.get("/api/ai/quota", headers=ala).json()["tokens"] == 12
    assert client.get(f"/api/trips/{made['id']}/report", headers=ala).status_code == 404


# --- the bucket ---------------------------------------------------------------------------


def test_twelve_reports_then_one_back_every_two_hours(
    client: TestClient, ala: Headers, bob: Headers, clock: Clock
) -> None:
    made = trip(client, ala)
    assert client.get("/api/ai/quota", headers=ala).json() == {
        "tokens": 12,
        "capacity": 12,
        "next_token_in": None,
    }
    for _ in range(12):
        assert generate(client, ala, made["id"]).status_code == 200

    empty = generate(client, ala, made["id"])
    assert empty.status_code == 429
    assert empty.json()["detail"] == "ai_quota"
    assert empty.headers["Retry-After"] == "7201"
    # someone else's bucket is their own
    assert generate(client, bob, trip(client, bob)["id"]).status_code == 200

    clock.now += timedelta(hours=1)
    assert generate(client, ala, made["id"]).status_code == 429
    clock.now += timedelta(hours=1)
    assert generate(client, ala, made["id"]).status_code == 200
    assert generate(client, ala, made["id"]).status_code == 429

    clock.now += timedelta(days=3)  # refills only up to the top
    assert client.get("/api/ai/quota", headers=ala).json()["tokens"] == 12


# --- sections, editing, sharing ----------------------------------------------------------


def test_rewriting_a_section_changes_only_that_section(
    client: TestClient, ala: Headers, writer: FakeWriter
) -> None:
    made = trip(client, ala)
    first = generate(client, ala, made["id"]).json()["report"]

    response = generate(client, ala, made["id"], section=1, language="pl")

    assert response.status_code == 200, response.text
    report = response.json()["report"]
    assert report["title"] == first["title"]
    assert report["sections"][0] == first["sections"][0]
    assert report["sections"][1]["heading"] == "Dzień 2 (2)"
    assert report["sections"][2] == first["sections"][2]
    instructions, facts = writer.calls[1]
    assert "section 2" in instructions
    assert "<report>" in facts
    assert "Dzień 1 (1)" in facts


def test_a_section_needs_a_report_that_has_it(
    client: TestClient, ala: Headers, writer: FakeWriter
) -> None:
    made = trip(client, ala)
    assert generate(client, ala, made["id"], section=0).status_code == 409
    generate(client, ala, made["id"])
    assert generate(client, ala, made["id"], section=3).status_code == 409
    assert client.get("/api/ai/quota", headers=ala).json()["tokens"] == 11  # 409s are free


def test_an_edited_report_is_saved_and_shared_once_final(client: TestClient, ala: Headers) -> None:
    made = trip(client, ala)
    token = client.patch(
        f"/api/trips/{made['id']}", json={"visibility": "link"}, headers=ala
    ).json()["share_token"]
    edited = {
        "title": "Moje Bieszczady",
        "sections": [{"heading": " Tarnica ", "body": "Wiatr i jagody."}],
        "status": "draft",
    }

    saved = client.put(f"/api/trips/{made['id']}/report", json=edited, headers=ala)

    assert saved.status_code == 200, saved.text
    assert saved.json()["sections"] == [{"heading": "Tarnica", "body": "Wiatr i jagody."}]
    assert saved.json()["model"] is None
    assert client.get(f"/api/shared/{token}").json()["report"] is None  # a draft stays private

    client.put(f"/api/trips/{made['id']}/report", json={**edited, "status": "final"}, headers=ala)
    shared = client.get(f"/api/shared/{token}").json()["report"]
    assert shared == {
        "title": "Moje Bieszczady",
        "sections": [{"heading": "Tarnica", "body": "Wiatr i jagody."}],
    }


def test_a_report_needs_a_title_and_a_section(client: TestClient, ala: Headers) -> None:
    made = trip(client, ala)
    url = f"/api/trips/{made['id']}/report"
    assert client.put(url, json={"title": "x", "sections": []}, headers=ala).status_code == 422
    no_title = {"title": " ", "sections": [{"heading": "a", "body": ""}]}
    assert client.put(url, json=no_title, headers=ala).status_code == 422


# --- Gemini over HTTP --------------------------------------------------------------------


def gemini(handler: Any) -> ai.Gemini:
    return ai.Gemini("secret-key", "gemini-test", transport=httpx2.MockTransport(handler))


def test_gemini_gets_the_key_in_a_header_and_answers_with_a_report() -> None:
    seen: list[httpx2.Request] = []
    story = {"title": "T", "sections": [{"heading": "H", "body": "B"}]}

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        text = json.dumps(story)
        return httpx2.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})

    assert gemini(handler).write("be kind", "<notes/>") == Story.model_validate(story)
    request = seen[0]
    assert request.url.path == "/v1beta/models/gemini-test:generateContent"
    assert "secret-key" not in str(request.url)
    assert request.headers["x-goog-api-key"] == "secret-key"
    sent = json.loads(request.content)
    assert sent["systemInstruction"]["parts"][0]["text"] == "be kind"
    assert sent["generationConfig"]["responseMimeType"] == "application/json"


@pytest.mark.parametrize(
    "answer",
    [
        httpx2.Response(429, json={"error": {"status": "RESOURCE_EXHAUSTED"}}),
        httpx2.Response(200, json={"candidates": []}),
        httpx2.Response(200, json={"candidates": [{"content": {"parts": [{"text": "{}"}]}}]}),
    ],
)
def test_gemini_errors_and_odd_answers_are_failures(answer: httpx2.Response) -> None:
    def handler(_request: httpx2.Request) -> httpx2.Response:
        return answer

    with pytest.raises(ai.AiFailed):
        gemini(handler).write("x", "y")


def test_the_writer_exists_only_with_a_key_and_a_model() -> None:
    assert ai.writer_from_settings(None, "m") is None
    assert ai.writer_from_settings("k", None) is None
    assert isinstance(ai.writer_from_settings("k", "m"), ai.Gemini)


def test_new_text_for_a_final_report_goes_back_to_a_draft(client: TestClient, ala: Headers) -> None:
    made = trip(client, ala)
    token = client.patch(
        f"/api/trips/{made['id']}", json={"visibility": "link"}, headers=ala
    ).json()["share_token"]
    entry(client, ala, made["id"])
    story = generate(client, ala, made["id"]).json()["report"]
    final = {"title": story["title"], "sections": story["sections"], "status": "final"}
    client.put(f"/api/trips/{made['id']}/report", json=final, headers=ala)

    again = generate(client, ala, made["id"], section=0).json()["report"]

    assert again["status"] == "draft"
    assert client.get(f"/api/shared/{token}").json()["report"] is None


def test_two_tabs_racing_for_tokens_each_spend_one(engine: Engine, db: Session) -> None:
    user = User(email="ala@example.com", password_hash="x", display_name="Ala")
    user.ai_tokens, user.ai_tokens_at = 1.5, NOW
    db.add(user)
    db.commit()
    with sessionmaker(engine)() as other:
        mine = db.get(User, user.id)
        theirs = other.get(User, user.id)
        assert mine and theirs and mine.ai_tokens == theirs.ai_tokens == 1.5

        assert ai.take_token(other, theirs, NOW) == 0  # the other tab wins the race
        other.commit()
        waited = ai.take_token(db, mine, NOW)  # this one read 1.5 before it

    assert waited > 0  # 0.5 left: no report, not a second one from the same token
    db.commit()
    db.refresh(user)
    assert user.ai_tokens == 0.5
