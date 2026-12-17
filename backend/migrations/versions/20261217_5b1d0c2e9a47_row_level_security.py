"""row level security on every table (Supabase)

Supabase publishes the public schema through its REST API, reachable with the public anon
key. Row level security with no policies shuts that door: the API sees no rows. The
backend connects as the tables' owner, which row level security does not restrict.
Postgres only; SQLite has no such API and no RLS.

Revision ID: 5b1d0c2e9a47
Revises: 34828219737e
Create Date: 2026-12-17 10:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5b1d0c2e9a47"
down_revision: str | Sequence[str] | None = "34828219737e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    "users",
    "refresh_tokens",
    "trips",
    "entries",
    "gpx_tracks",
    "likes",
    "reports",
    "photos",
    "alembic_version",
)


def _postgres() -> bool:
    return op.get_bind().dialect.name == "postgresql"


def upgrade() -> None:
    if not _postgres():
        return
    for table in TABLES:
        op.execute(sa.text(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY'))


def downgrade() -> None:
    if not _postgres():
        return
    for table in TABLES:
        op.execute(sa.text(f'ALTER TABLE "{table}" DISABLE ROW LEVEL SECURITY'))
