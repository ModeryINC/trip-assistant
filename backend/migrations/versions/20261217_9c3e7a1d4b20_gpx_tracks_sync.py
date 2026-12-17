"""gpx tracks: synced from devices, simplified points

The table was never used before this step (no GPX import yet), so its columns change
without carrying data over: the GeoJSON column gives way to simplified points.

Revision ID: 9c3e7a1d4b20
Revises: 5b1d0c2e9a47
Create Date: 2026-12-17 14:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "9c3e7a1d4b20"
down_revision: str | Sequence[str] | None = "5b1d0c2e9a47"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(sa.text("DELETE FROM gpx_tracks"))
    with op.batch_alter_table("gpx_tracks", schema=None) as batch_op:
        batch_op.drop_column("geojson")
        batch_op.add_column(sa.Column("client_id", sa.Uuid(), nullable=False))
        batch_op.add_column(sa.Column("points", sa.JSON(), nullable=False))
        batch_op.add_column(sa.Column("elevation_loss_m", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("elevation_filled", sa.Boolean(), nullable=False))
        batch_op.add_column(sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
        batch_op.alter_column("distance_m", existing_type=sa.Float(), nullable=False)
        batch_op.create_unique_constraint(
            batch_op.f("uq_gpx_tracks_trip_id_client_id"), ["trip_id", "client_id"]
        )


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM gpx_tracks"))
    with op.batch_alter_table("gpx_tracks", schema=None) as batch_op:
        batch_op.drop_constraint(batch_op.f("uq_gpx_tracks_trip_id_client_id"), type_="unique")
        batch_op.alter_column("distance_m", existing_type=sa.Float(), nullable=True)
        batch_op.drop_column("updated_at")
        batch_op.drop_column("elevation_filled")
        batch_op.drop_column("elevation_loss_m")
        batch_op.drop_column("points")
        batch_op.drop_column("client_id")
        batch_op.add_column(sa.Column("geojson", sa.JSON(), nullable=False))
