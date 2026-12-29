"""Shared pytest fixtures.

Tests run against an in-memory SQLite database (no PostgreSQL/Docker required).
Every test gets a fresh schema.

To run the same suite against a real server, point TEST_DATABASE_URL at a THROWAWAY database
(all tables are created and dropped for every test), e.g.
``TEST_DATABASE_URL=postgresql+psycopg://shopflow:shopflow@localhost:5432/shopflow_test pytest``.
"""

import os

# Must be set before the app is imported.
os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = "sqlite+pysqlite://"
os.environ["SECRET_KEY"] = "test-secret-key-that-is-long-enough-for-hs256"
os.environ["CORS_ORIGINS"] = ""
os.environ["BCRYPT_ROUNDS"] = "4"  # minimum cost: hashing at the default cost dominates runtime
# No background order-expiry thread: tests call app.services.orders.expire_stale_orders directly.
os.environ["ORDER_EXPIRY_INTERVAL_SECONDS"] = "0"

from collections.abc import Callable, Generator  # noqa: E402
from decimal import Decimal  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, event  # noqa: E402
from sqlalchemy.orm import Session, sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import models  # noqa: E402,F401  (registers all models on Base.metadata)
from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Category, Product, User  # noqa: E402
from app.services.demo import demo_logins_per_client, demo_logins_total  # noqa: E402
from app.services.login_throttle import login_throttle  # noqa: E402
from app.services.password_reset import (  # noqa: E402
    reset_requests_per_client,
    reset_requests_per_email,
)
from app.services.promo_codes import promo_code_throttle  # noqa: E402
from app.services.search import reset_trigram_cache  # noqa: E402

API = "/api/v1"
DEFAULT_PASSWORD = "password123"

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "sqlite+pysqlite://")

if TEST_DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        TEST_DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
        # SQLite's lower() only knows ASCII; PostgreSQL lower-cases Cyrillic too ("Наушники").
        dbapi_connection.create_function(
            "lower", 1, lambda value: value.lower() if isinstance(value, str) else value
        )

else:
    engine = create_engine(TEST_DATABASE_URL)


TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


IS_POSTGRES = engine.dialect.name == "postgresql"


@pytest.fixture(autouse=True)
def _schema() -> Generator[None, None, None]:
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


_IN_MEMORY_LIMITERS = (
    login_throttle,
    promo_code_throttle,
    reset_requests_per_email,
    reset_requests_per_client,
    demo_logins_per_client,
    demo_logins_total,
)


@pytest.fixture(autouse=True)
def _reset_login_throttle() -> Generator[None, None, None]:
    for limiter in _IN_MEMORY_LIMITERS:
        limiter.clear()
    reset_trigram_cache()
    yield
    for limiter in _IN_MEMORY_LIMITERS:
        limiter.clear()
    reset_trigram_cache()


@pytest.fixture
def db() -> Generator[Session, None, None]:
    """A session for arranging/asserting data directly in tests."""
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


# ---------- factories ----------


@pytest.fixture
def create_user(db: Session) -> Callable[..., User]:
    def _create(
        email: str = "user@example.com",
        password: str = DEFAULT_PASSWORD,
        *,
        full_name: str | None = "Test User",
        is_admin: bool = False,
        is_active: bool = True,
        is_demo: bool = False,
    ) -> User:
        user = User(
            email=email,
            hashed_password=hash_password(password),
            full_name=full_name,
            is_admin=is_admin,
            is_active=is_active,
            is_demo=is_demo,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    return _create


@pytest.fixture
def create_category(db: Session) -> Callable[..., Category]:
    counter = {"n": 0}

    def _create(
        name: str | None = None, slug: str | None = None, description: str | None = None
    ) -> Category:
        counter["n"] += 1
        n = counter["n"]
        category = Category(
            name=name or f"Category {n}",
            slug=slug or f"category-{n}",
            description=description,
        )
        db.add(category)
        db.commit()
        db.refresh(category)
        return category

    return _create


@pytest.fixture
def create_product(db: Session) -> Callable[..., Product]:
    counter = {"n": 0}

    def _create(
        name: str | None = None,
        slug: str | None = None,
        *,
        price: Decimal | str | int = Decimal("100.00"),
        stock: int = 10,
        is_active: bool = True,
        category: Category | None = None,
        description: str | None = None,
        name_en: str | None = None,
    ) -> Product:
        counter["n"] += 1
        n = counter["n"]
        product = Product(
            name=name or f"Product {n}",
            slug=slug or f"product-{n}",
            price=Decimal(str(price)),
            stock=stock,
            is_active=is_active,
            category_id=category.id if category else None,
            description=description,
            name_en=name_en,
        )
        db.add(product)
        db.commit()
        db.refresh(product)
        return product

    return _create


# ---------- auth helpers ----------


def login(client: TestClient, email: str, password: str = DEFAULT_PASSWORD) -> dict[str, str]:
    """Log in via the API and return an Authorization header dict."""
    response = client.post(f"{API}/auth/login", data={"username": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def user(create_user: Callable[..., User]) -> User:
    return create_user("user@example.com")


@pytest.fixture
def admin(create_user: Callable[..., User]) -> User:
    return create_user("admin@example.com", is_admin=True, full_name="Admin")


@pytest.fixture
def user_headers(client: TestClient, user: User) -> dict[str, str]:
    return login(client, user.email)


@pytest.fixture
def admin_headers(client: TestClient, admin: User) -> dict[str, str]:
    return login(client, admin.email)


# ---------- demo login ----------


@pytest.fixture
def demo_login_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "DEMO_LOGIN_ENABLED", True)


def demo_login(client: TestClient, role: str = "customer") -> dict[str, str]:
    """One-click demo login (DEMO_LOGIN_ENABLED must be on); an Authorization header dict."""
    response = client.post(f"{API}/auth/demo-login", json={"role": role})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
