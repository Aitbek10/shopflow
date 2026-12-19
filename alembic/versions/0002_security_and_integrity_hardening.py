"""security and integrity hardening

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-19 12:00:00.000000

- ``users.token_version`` (INTEGER NOT NULL DEFAULT 0): the ``ver`` claim of access tokens.
  Bumping it revokes every token issued so far (password change, deactivation, loss of admin
  rights). Tokens issued before this migration carry no ``ver`` and must be renewed (log in).
- ``ix_cart_items_product_id`` / ``ix_order_items_product_id``: ON DELETE CASCADE / SET NULL
  look rows up by ``product_id`` when a product is deleted; without them every product deletion
  scans the whole (ever growing) ``order_items`` table while holding the product row lock.
- ``orders.total_amount`` widened from NUMERIC(12, 2) to NUMERIC(14, 2): two cart lines of
  100 x 99,999,999.99 no longer overflow (checkout also rejects totals that do not fit).

Batch operations: SQLite recreates the table, PostgreSQL gets plain ALTER TABLE statements.
On a large production ``order_items`` table consider building the index with
``postgresql_concurrently=True`` inside ``op.get_context().autocommit_block()`` instead.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(
            sa.Column("token_version", sa.Integer(), server_default="0", nullable=False)
        )

    with op.batch_alter_table("orders") as batch_op:
        batch_op.alter_column(
            "total_amount",
            existing_type=sa.Numeric(precision=12, scale=2),
            type_=sa.Numeric(precision=14, scale=2),
            existing_nullable=False,
        )

    op.create_index(op.f("ix_cart_items_product_id"), "cart_items", ["product_id"], unique=False)
    op.create_index(
        op.f("ix_order_items_product_id"), "order_items", ["product_id"], unique=False
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_order_items_product_id"), table_name="order_items")
    op.drop_index(op.f("ix_cart_items_product_id"), table_name="cart_items")

    with op.batch_alter_table("orders") as batch_op:
        batch_op.alter_column(
            "total_amount",
            existing_type=sa.Numeric(precision=14, scale=2),
            type_=sa.Numeric(precision=12, scale=2),
            existing_nullable=False,
        )

    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("token_version")
