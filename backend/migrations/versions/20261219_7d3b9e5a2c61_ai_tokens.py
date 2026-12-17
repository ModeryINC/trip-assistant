"""users: AI report token bucket

Revision ID: 7d3b9e5a2c61
Revises: 4f2a8c6e1b93
Create Date: 2026-12-19 09:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "7d3b9e5a2c61"
down_revision: str | Sequence[str] | None = "4f2a8c6e1b93"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("ai_tokens", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("ai_tokens_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("ai_tokens_at")
        batch_op.drop_column("ai_tokens")
