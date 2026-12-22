"""demo login accounts, product specifications, trigram search

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-21 12:00:00.000000

- ``users.is_demo``: accounts created by the one-click demo login (existing users: false).
- ``products.specs``: specifications for the comparison table, a JSON list
  (existing products: ``[]``; the seed script fills in the demo products).
- PostgreSQL only: the ``pg_trgm`` extension for typo-tolerant search suggestions. It is
  optional: it is created inside a SAVEPOINT, so a missing privilege or a server without the
  extension only logs a warning (the application then falls back to fuzzy matching in Python).
  The downgrade leaves the extension installed: other objects may use it, and it changes
  nothing for the application.
- The downgrade also removes the demo accounts (those with orders are deactivated): without
  ``is_demo`` the older application would treat the demo admin as a REAL administrator, and
  anybody may hold a token for it.

Safe on a populated database: both columns are added with a server default.
"""

import logging
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

logger = logging.getLogger("alembic.runtime.migration")

CREATE_TRIGRAM_EXTENSION = "CREATE EXTENSION IF NOT EXISTS pg_trgm"


def _create_trigram_extension() -> None:
    if context.is_offline_mode():
        op.execute(CREATE_TRIGRAM_EXTENSION)
        return
    bind = op.get_bind()
    try:
        # A failed statement aborts a PostgreSQL transaction: the SAVEPOINT keeps the rest of
        # the migration (and of the deploy) going without the extension.
        with bind.begin_nested():
            bind.execute(sa.text(CREATE_TRIGRAM_EXTENSION))
    except sa.exc.DBAPIError as exc:
        logger.warning(
            "pg_trgm is not available (%s): search suggestions use the Python fallback",
            exc.__class__.__name__,
        )


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(
            sa.Column("is_demo", sa.Boolean(), server_default=sa.false(), nullable=False)
        )

    with op.batch_alter_table("products") as batch_op:
        batch_op.add_column(
            sa.Column("specs", sa.JSON(), server_default=sa.text("'[]'"), nullable=False)
        )

    if op.get_context().dialect.name == "postgresql":
        _create_trigram_extension()


def _remove_demo_accounts() -> None:
    """Close every demo account: the older application does not know their restrictions."""
    users = sa.table(
        "users",
        sa.column("id", sa.Integer),
        sa.column("is_active", sa.Boolean),
        sa.column("is_admin", sa.Boolean),
        sa.column("is_demo", sa.Boolean),
        sa.column("token_version", sa.Integer),
    )
    # First of all no demo account keeps any rights or valid tokens.
    op.execute(
        users.update()
        .where(users.c.is_demo.is_(sa.true()))
        .values(is_active=False, is_admin=False, token_version=users.c.token_version + 1)
    )
    # Then delete those nothing important refers to. The dependent rows go explicitly: SQLite
    # only cascades with "PRAGMA foreign_keys=ON".
    referenced = [
        sa.exists().where(table.c.user_id == users.c.id)
        for table in (sa.table(name, sa.column("user_id")) for name in ("orders", "reviews"))
    ]
    removable = sa.and_(users.c.is_demo.is_(sa.true()), *(~reference for reference in referenced))
    for name in ("cart_items", "favorites", "password_reset_tokens"):
        dependent = sa.table(name, sa.column("user_id", sa.Integer))
        op.execute(
            dependent.delete().where(
                dependent.c.user_id.in_(sa.select(users.c.id).where(removable))
            )
        )
    op.execute(users.delete().where(removable))


def downgrade() -> None:
    """Downgrade schema (the demo accounts are removed, see the module docstring)."""
    _remove_demo_accounts()

    with op.batch_alter_table("products") as batch_op:
        batch_op.drop_column("specs")

    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("is_demo")
