"""users: avatar

Revision ID: 4f2a8c6e1b93
Revises: 9c3e7a1d4b20
Create Date: 2026-12-18 09:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "4f2a8c6e1b93"
down_revision: str | Sequence[str] | None = "9c3e7a1d4b20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("avatar_path", sa.String(length=255), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("avatar_path")
