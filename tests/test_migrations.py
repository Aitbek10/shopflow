"""The Alembic migrations build the same schema as the models, and 0003 can be rolled back.

Runs on a fresh SQLite file database (independent of TEST_DATABASE_URL); the PostgreSQL run of
``alembic upgrade head`` / ``downgrade -1`` is part of the manual release checks (README).
"""

from decimal import Decimal
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, inspect, text

from app.db.base import Base

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def migrate(tmp_path):
    engine = create_engine(f"sqlite+pysqlite:///{tmp_path / 'migrations.db'}")
    config = Config(str(ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(ROOT / "alembic"))

    def _run(action, revision):
        with engine.begin() as connection:
            config.attributes["connection"] = connection
            getattr(command, action)(config, revision)

    yield engine, _run
    engine.dispose()


def test_upgrade_matches_models_and_downgrade_works(migrate):
    engine, run = migrate
    run("upgrade", "0002")
    with engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO users (id, email, hashed_password, is_active, is_admin) "
                "VALUES (1, 'a@example.com', 'x', 1, 0)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO orders (id, user_id, status, total_amount, shipping_address) "
                "VALUES (1, 1, 'paid', 123.45, 'somewhere')"
            )
        )

    run("upgrade", "head")

    with engine.connect() as conn:
        # Existing orders: subtotal = total, no discount.
        row = conn.execute(
            text("SELECT subtotal, discount_amount, promo_code FROM orders WHERE id = 1")
        ).one()
        assert (Decimal(str(row[0])), Decimal(str(row[1])), row[2]) == (
            Decimal("123.45"),
            Decimal("0"),
            None,
        )
        context = MigrationContext.configure(conn, opts={"compare_type": False})
        assert compare_metadata(context, Base.metadata) == []

    run("downgrade", "0002")
    tables = set(inspect(engine).get_table_names())
    assert not tables & {"reviews", "favorites", "promo_codes", "product_images"}
    assert "subtotal" not in {column["name"] for column in inspect(engine).get_columns("orders")}

    run("upgrade", "head")
    assert {"reviews", "favorites", "promo_codes", "product_images", "password_reset_tokens"} <= (
        set(inspect(engine).get_table_names())
    )
