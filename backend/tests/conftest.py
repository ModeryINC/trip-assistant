import os
from collections.abc import Callable, Iterator

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings
from app.db import Base, make_engine
from app.main import create_app
from tests.fakes import FakeStorage


@pytest.fixture
def settings() -> Settings:
    return Settings(
        _env_file=None,  # type: ignore[call-arg]
        environment="test",
        database_url="sqlite://",
        jwt_secret=SecretStr("test-secret-" + "x" * 32),
    )


@pytest.fixture
def engine() -> Iterator[Engine]:
    # CI sets TEST_DATABASE_URL to a Postgres service; locally tests use in-memory SQLite.
    engine = make_engine(os.environ.get("TEST_DATABASE_URL", "sqlite://"))
    Base.metadata.create_all(engine)
    yield engine
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    with sessionmaker(engine, expire_on_commit=False)() as session:
        yield session


@pytest.fixture
def storage() -> FakeStorage:
    return FakeStorage()


@pytest.fixture
def client(settings: Settings, engine: Engine, storage: FakeStorage) -> Iterator[TestClient]:
    with TestClient(create_app(settings, engine=engine, storage=storage)) as client:
        yield client


@pytest.fixture
def login_as(client: TestClient) -> Callable[[str], dict[str, str]]:
    """Registers a user and returns Authorization headers for them."""

    def _login(email: str) -> dict[str, str]:
        response = client.post(
            "/api/auth/register",
            json={"email": email, "password": "mech-i-kompas-2026", "display_name": email[:3]},
        )
        assert response.status_code == 201, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return _login


@pytest.fixture
def ala(login_as: Callable[[str], dict[str, str]]) -> dict[str, str]:
    return login_as("ala@example.com")


@pytest.fixture
def bob(login_as: Callable[[str], dict[str, str]]) -> dict[str, str]:
    return login_as("bob@example.com")
