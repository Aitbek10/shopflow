"""english texts of the catalog

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-28 12:00:00.000000

- ``products`` and ``categories``: ``name_en``, ``description_en``;
- ``order_items.product_name_en``: the English name in the snapshot an order keeps.

NULL means "not translated": the storefront then shows the main (Russian) text. The English
texts of the specifications live next to the Russian ones in ``products.specs`` (JSON), so they
need no column. The seed script translates the demo catalog.

Safe on a populated database: every column is nullable. The downgrade drops the columns; the
older application ignores the extra keys in ``products.specs``.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0005"
down_revision: str | Sequence[str] | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table("categories") as batch_op:
        batch_op.add_column(sa.Column("name_en", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("description_en", sa.Text(), nullable=True))

    with op.batch_alter_table("products") as batch_op:
        batch_op.add_column(sa.Column("name_en", sa.String(length=200), nullable=True))
        batch_op.add_column(sa.Column("description_en", sa.Text(), nullable=True))

    with op.batch_alter_table("order_items") as batch_op:
        batch_op.add_column(sa.Column("product_name_en", sa.String(length=200), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("order_items") as batch_op:
        batch_op.drop_column("product_name_en")

    with op.batch_alter_table("products") as batch_op:
        batch_op.drop_column("description_en")
        batch_op.drop_column("name_en")

    with op.batch_alter_table("categories") as batch_op:
        batch_op.drop_column("description_en")
        batch_op.drop_column("name_en")
