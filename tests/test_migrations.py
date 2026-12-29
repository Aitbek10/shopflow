"""The Alembic migrations build the same schema as the models, and can be rolled back.

Runs on a fresh SQLite file database (independent of TEST_DATABASE_URL). With TEST_DATABASE_URL
pointing at PostgreSQL, 0004 is also checked in a temporary PostgreSQL database.
"""

import uuid
from decimal import Decimal
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, make_url, text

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


def _populate_0003(conn) -> None:
    """Rows as a live 0003 database has them, before demo login and specifications existed."""
    conn.execute(
        text(
            "INSERT INTO users (id, email, hashed_password, is_active, is_admin) "
            "VALUES (1, 'a@example.com', 'x', true, true)"
        )
    )
    conn.execute(
        text(
            "INSERT INTO products (id, name, slug, price, stock, is_active) "
            "VALUES (1, 'Phone', 'phone', 100, 5, true)"
        )
    )


def _check_0004_defaults(conn) -> None:
    assert conn.execute(text("SELECT is_demo FROM users WHERE id = 1")).scalar_one() in (False, 0)
    specs = conn.execute(text("SELECT specs FROM products WHERE id = 1")).scalar_one()
    assert specs in ([], "[]")
    # New rows get the defaults too (raw SQL: the server defaults, not the ORM ones).
    conn.execute(
        text(
            "INSERT INTO users (id, email, hashed_password, is_active, is_admin) "
            "VALUES (2, 'b@example.com', 'x', true, false)"
        )
    )
    assert conn.execute(text("SELECT is_demo FROM users WHERE id = 2")).scalar_one() in (False, 0)


def _extensions(conn) -> set[str]:
    return set(conn.execute(text("SELECT extname FROM pg_extension")).scalars())


def _columns(engine, table: str) -> set[str]:
    return {column["name"] for column in inspect(engine).get_columns(table)}


def test_0004_on_a_populated_database(migrate):
    engine, run = migrate
    run("upgrade", "0003")
    with engine.begin() as conn:
        _populate_0003(conn)

    run("upgrade", "head")

    with engine.begin() as conn:
        _check_0004_defaults(conn)
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={"compare_type": True})
        assert compare_metadata(context, Base.metadata) == []

    run("downgrade", "0003")
    assert "is_demo" not in _columns(engine, "users")
    assert "specs" not in _columns(engine, "products")
    with engine.connect() as conn:  # the data is still there
        assert conn.execute(text("SELECT count(*) FROM products")).scalar_one() == 1

    run("upgrade", "head")
    assert "is_demo" in _columns(engine, "users")
    assert "specs" in _columns(engine, "products")


def _add_demo_accounts(conn) -> None:
    """The demo admin (id 10), a shopper without orders (11) and one with an order (12)."""
    for user_id, email, is_admin in (
        (10, "demo-admin@example.com", True),
        (11, "demo-shopper-000000000011@example.com", False),
        (12, "demo-shopper-000000000012@example.com", False),
    ):
        conn.execute(
            text(
                "INSERT INTO users "
                "(id, email, hashed_password, is_active, is_admin, is_demo, token_version) "
                "VALUES (:id, :email, '!x', true, :is_admin, true, 3)"
            ),
            {"id": user_id, "email": email, "is_admin": is_admin},
        )
    conn.execute(text("INSERT INTO cart_items (user_id, product_id, quantity) VALUES (11, 1, 1)"))
    conn.execute(text("INSERT INTO favorites (user_id, product_id) VALUES (11, 1)"))
    conn.execute(
        text(
            "INSERT INTO orders (id, user_id, status, total_amount, subtotal, shipping_address) "
            "VALUES (1, 12, 'cancelled', 100, 100, 'address')"
        )
    )


def _check_demo_accounts_are_closed(conn) -> None:
    """After the downgrade nothing knows the demo rules: no demo account may stay usable."""
    accounts = conn.execute(
        text("SELECT id, is_active, is_admin, token_version FROM users ORDER BY id")
    ).all()
    assert [tuple(account) for account in accounts] == [(1, True, True, 0), (12, False, False, 4)]
    for table in ("cart_items", "favorites"):
        assert conn.execute(text(f"SELECT count(*) FROM {table}")).scalar_one() == 0


def test_0004_downgrade_closes_the_demo_accounts(migrate):
    engine, run = migrate
    run("upgrade", "0003")
    with engine.begin() as conn:
        _populate_0003(conn)
    run("upgrade", "0004")
    with engine.begin() as conn:
        _add_demo_accounts(conn)

    run("downgrade", "0003")

    with engine.connect() as conn:
        _check_demo_accounts_are_closed(conn)


@pytest.fixture
def pg_database():
    """A temporary PostgreSQL database next to the TEST_DATABASE_URL one."""
    from tests.conftest import IS_POSTGRES, TEST_DATABASE_URL

    if not IS_POSTGRES:
        pytest.skip("needs TEST_DATABASE_URL pointing at PostgreSQL")
    server = make_url(TEST_DATABASE_URL)
    name = f"shopflow_migrations_{uuid.uuid4().hex[:8]}"
    admin = create_engine(server, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    engine = create_engine(server.set(database=name))
    try:
        yield engine
    finally:
        engine.dispose()
        with admin.connect() as conn:
            conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        admin.dispose()


def test_0004_on_postgresql(pg_database):
    engine = pg_database
    config = Config(str(ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(ROOT / "alembic"))

    def run(action, revision):
        with engine.begin() as connection:
            config.attributes["connection"] = connection
            getattr(command, action)(config, revision)

    run("upgrade", "0003")
    with engine.begin() as conn:
        _populate_0003(conn)

    run("upgrade", "head")

    with engine.begin() as conn:
        _check_0004_defaults(conn)
        assert "pg_trgm" in _extensions(conn)
        conn.execute(text("DELETE FROM users WHERE id = 2"))
        _add_demo_accounts(conn)
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={"compare_type": True})
        assert compare_metadata(context, Base.metadata) == []

    run("downgrade", "0003")
    assert "specs" not in _columns(engine, "products")
    with engine.connect() as conn:
        _check_demo_accounts_are_closed(conn)
    run("upgrade", "head")  # pg_trgm is already there: still fine
    assert "specs" in _columns(engine, "products")


@pytest.fixture
def limited_role(pg_database):
    """A role that owns the shop's tables but may not create extensions in the database."""
    name = f"shopflow_limited_{uuid.uuid4().hex[:8]}"
    with pg_database.begin() as conn:
        conn.execute(text(f'CREATE ROLE "{name}"'))
        conn.execute(text(f'GRANT USAGE, CREATE ON SCHEMA public TO "{name}"'))
    try:
        yield name
    finally:
        with pg_database.begin() as conn:
            conn.execute(text(f'DROP OWNED BY "{name}" CASCADE'))
            conn.execute(text(f'DROP ROLE "{name}"'))


def test_0004_without_the_right_to_create_extensions(pg_database, limited_role, caplog):
    config = Config(str(ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(ROOT / "alembic"))

    with pg_database.begin() as connection:
        connection.execute(text(f'SET LOCAL ROLE "{limited_role}"'))
        config.attributes["connection"] = connection
        command.upgrade(config, "head")

    # The migration went through as a whole, only without the optional extension.
    assert "is_demo" in _columns(pg_database, "users")
    assert "specs" in _columns(pg_database, "products")
    with pg_database.connect() as conn:
        assert "pg_trgm" not in _extensions(conn)
        version = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    assert version == ScriptDirectory.from_config(config).get_current_head()
