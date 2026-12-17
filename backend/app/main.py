from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Engine
from sqlalchemy.orm import sessionmaker

from app import middleware
from app.config import Settings, get_settings
from app.db import make_engine
from app.logs import configure_logging
from app.ratelimit import LoginRateLimiter
from app.routers import auth, community, health, photos, reports, sync, trips
from app.services.ai import StoryWriter, writer_from_settings
from app.services.conditions import ConditionsSource, OpenMeteo
from app.storage import PhotoStorage, storage_from_settings


def create_app(
    settings: Settings | None = None,
    *,
    engine: Engine | None = None,
    storage: PhotoStorage | None = None,
    conditions: ConditionsSource | None = None,
    writer: StoryWriter | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    if settings.environment != "test":
        configure_logging()
    engine = engine or make_engine(settings.database_url)

    app = FastAPI(title="Trip Assistant API", version=settings.app_version)
    app.state.settings = settings
    app.state.engine = engine
    app.state.sessionmaker = sessionmaker(engine, expire_on_commit=False)
    app.state.login_limiter = LoginRateLimiter()
    app.state.storage = storage or storage_from_settings(settings)
    # Weather and terrain for entries; never called from tests unless a source is given.
    online = settings.open_meteo_enabled and settings.environment != "test"
    app.state.conditions = conditions or (OpenMeteo() if online else None)
    # AI reports: Gemini when its key and model are set; tests pass a fake writer
    key = settings.gemini_api_key.get_secret_value() if settings.gemini_api_key else None
    app.state.writer = writer or (
        writer_from_settings(key, settings.gemini_model) if settings.environment != "test" else None
    )

    middleware.install(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,  # refresh token travels in an httpOnly cookie
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Retry-After", "X-Request-ID"],
    )
    for module in (health, auth, trips, photos, sync, community, reports):
        app.include_router(module.router, prefix="/api")
    return app
