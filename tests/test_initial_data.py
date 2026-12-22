import logging

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select

from app import initial_data
from app.core.config import DEFAULT_SECRET_KEY, EXAMPLE_DB_PASSWORD, Settings
from app.core.security import verify_password
from app.models import Category, Product, PromoCode, User
from app.schemas.product import ProductCreate
from tests.conftest import API, demo_login, login

STRONG_KEY = "k" * 40

ADMIN_PASSWORD = "admin-password-1"


@pytest.fixture
def configure(monkeypatch):
    def _configure(**overrides: object) -> None:
        values = {
            "ENVIRONMENT": "test",
            "FIRST_ADMIN_EMAIL": "Admin@Example.com",
            "FIRST_ADMIN_PASSWORD": ADMIN_PASSWORD,
            "SEED_DEMO_DATA": False,
        } | overrides
        for name, value in values.items():
            monkeypatch.setattr(initial_data.settings, name, value)

    return _configure


def _count(db, model) -> int:
    return db.scalar(select(func.count()).select_from(model))


def test_creates_admin_with_normalized_email(db, client, configure):
    configure()

    initial_data.init_data(db)
    initial_data.init_data(db)  # idempotent

    admins = db.scalars(select(User)).all()
    assert [(u.email, u.is_admin, u.is_active) for u in admins] == [
        ("admin@example.com", True, True)
    ]
    # The seeded admin can log in through the API and use admin endpoints.
    headers = login(client, "ADMIN@example.com", ADMIN_PASSWORD)
    assert client.get(f"{API}/users", headers=headers).status_code == 200


def test_the_demo_admin_does_not_stand_in_for_a_real_one(db, client, configure, demo_login_enabled):
    """A visitor used the demo login before FIRST_ADMIN_* were set: the shop still needs an
    administrator who can change something."""
    demo_login(client, "admin")
    configure()

    initial_data.init_data(db)

    admins = db.scalars(select(User).where(User.is_admin.is_(True)).order_by(User.id)).all()
    assert [(admin.email, admin.is_demo) for admin in admins] == [
        ("demo-admin@example.com", True),
        ("admin@example.com", False),
    ]


def test_promotes_existing_user_whose_password_matches(db, client, configure, create_user):
    # The operator registered the account through the API with the same password.
    create_user("admin@example.com", ADMIN_PASSWORD)
    configure()

    initial_data.init_data(db)

    db.expire_all()
    user = db.scalar(select(User))
    assert user.is_admin is True
    assert verify_password(ADMIN_PASSWORD, user.hashed_password)
    headers = login(client, "admin@example.com", ADMIN_PASSWORD)
    assert client.get(f"{API}/users", headers=headers).status_code == 200


def test_does_not_promote_squatted_email(db, client, configure, caplog):
    """SEC-1/BL-2 (a): someone registered FIRST_ADMIN_EMAIL first, with their own password."""
    response = client.post(
        f"{API}/auth/register", json={"email": "admin@example.com", "password": "attacker-pw-1"}
    )
    assert response.status_code == 201
    configure(ENVIRONMENT="production")

    with caplog.at_level(logging.WARNING, logger="app.initial_data"):
        initial_data.init_data(db)  # no exception: a restart loop would be an outage
        initial_data.init_data(db)

    db.expire_all()
    assert db.scalar(select(User.is_admin)) is False
    assert "refusing to make it an admin" in caplog.text
    headers = login(client, "admin@example.com", "attacker-pw-1")
    assert client.get(f"{API}/users", headers=headers).status_code == 403
    # Nor can the operator's password be used to log in to the squatted account.
    response = client.post(
        f"{API}/auth/login", data={"username": "admin@example.com", "password": ADMIN_PASSWORD}
    )
    assert response.status_code == 401


def test_demoted_first_admin_is_not_promoted_again_on_restart(db, client, configure):
    """SEC-1/BL-2 (b): revoked admin rights must survive a container restart."""
    configure()
    initial_data.init_data(db)  # first start: creates admin@example.com
    first_admin = db.scalar(select(User))
    root = User(email="root@example.com", hashed_password="x", is_admin=True, is_active=True)
    db.add(root)
    first_admin.is_admin = False  # what PATCH /users/{id} {"is_admin": false} does
    db.commit()

    initial_data.init_data(db)  # restart

    db.expire_all()
    assert db.get(User, first_admin.id).is_admin is False
    headers = login(client, "admin@example.com", ADMIN_PASSWORD)
    assert client.get(f"{API}/users", headers=headers).status_code == 403


def test_no_admin_created_when_an_admin_already_exists(db, configure, create_user):
    create_user("root@example.com", is_admin=True)
    configure(FIRST_ADMIN_EMAIL="ops@example.com")

    initial_data.init_data(db)

    assert db.scalars(select(User.email)).all() == ["root@example.com"]


def test_skips_admin_when_not_configured(db, configure):
    configure(FIRST_ADMIN_EMAIL=None, FIRST_ADMIN_PASSWORD=None)

    initial_data.init_data(db)

    assert _count(db, User) == 0


@pytest.mark.parametrize(
    ("email", "password"),
    [("not-an-email", ADMIN_PASSWORD), ("admin@example.com", "short"), ("a@b.com", "x" * 73)],
)
def test_rejects_invalid_admin_credentials(db, configure, email, password):
    configure(FIRST_ADMIN_EMAIL=email, FIRST_ADMIN_PASSWORD=password)

    with pytest.raises(initial_data.InitialDataError):
        initial_data.init_data(db)
    assert _count(db, User) == 0


@pytest.mark.parametrize("environment", ["production", "development"])
def test_refuses_example_admin_password_outside_tests(db, configure, environment):
    configure(ENVIRONMENT=environment, FIRST_ADMIN_PASSWORD=initial_data.EXAMPLE_ADMIN_PASSWORD)

    with pytest.raises(initial_data.InitialDataError, match="example value"):
        initial_data.init_data(db)
    assert _count(db, User) == 0


def test_example_admin_password_never_promotes_existing_user(db, configure, create_user):
    create_user("admin@example.com", initial_data.EXAMPLE_ADMIN_PASSWORD)
    configure(ENVIRONMENT="production", FIRST_ADMIN_PASSWORD=initial_data.EXAMPLE_ADMIN_PASSWORD)

    with pytest.raises(initial_data.InitialDataError, match="example value"):
        initial_data.init_data(db)
    db.expire_all()
    assert db.scalar(select(User.is_admin)) is False


def test_seeds_demo_catalog_once(db, client, configure):
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)
    initial_data.init_data(db)

    assert _count(db, Category) == len(initial_data.DEMO_CATEGORIES)
    assert _count(db, Product) == len(initial_data.DEMO_PRODUCTS)
    response = client.get(f"{API}/products", params={"category_slug": "laptops", "limit": 100})
    assert response.status_code == 200
    assert response.json()["total"] == 3


def test_demo_catalog_skipped_when_products_exist(db, configure, create_product):
    create_product()
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)

    assert _count(db, Product) == 1
    assert _count(db, Category) == 0


def test_settings_errors_do_not_leak_secrets():
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            SECRET_KEY="too-short",
            FIRST_ADMIN_PASSWORD="very-secret-admin-password",
            DATABASE_URL="postgresql+psycopg://shopflow:db-password-123@db/shopflow",
        )

    message = str(exc_info.value)
    assert "SECRET_KEY must be set" in message
    for secret in ("too-short", "very-secret-admin-password", "db-password-123"):
        assert secret not in message


# ---------- settings guards (SEC-2, SEC-9) ----------


def _settings(**values: object) -> Settings:
    # _env_file=None: a developer's local .env must not influence these tests.
    return Settings(_env_file=None, **values)


@pytest.mark.parametrize("environment", [None, "production", " Production "])
def test_production_is_the_default_and_rejects_the_public_secret_key(monkeypatch, environment):
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.delenv("SECRET_KEY", raising=False)
    values = {} if environment is None else {"ENVIRONMENT": environment}

    with pytest.raises(ValidationError, match="SECRET_KEY must be set"):
        _settings(**values)


@pytest.mark.parametrize("environment", ["prod", "prd", "staging", ""])
def test_unknown_environment_is_rejected(environment):
    with pytest.raises(ValidationError):
        _settings(ENVIRONMENT=environment, SECRET_KEY=STRONG_KEY)


def test_environment_is_normalized_before_validation():
    assert _settings(ENVIRONMENT=" Production ", SECRET_KEY=STRONG_KEY).ENVIRONMENT == "production"


def test_development_with_public_key_starts_but_warns(caplog):
    with caplog.at_level(logging.WARNING, logger="app.core.config"):
        settings = _settings(ENVIRONMENT="development", SECRET_KEY=DEFAULT_SECRET_KEY)

    assert settings.ENVIRONMENT == "development"
    assert "anyone can forge access tokens" in caplog.text


@pytest.mark.parametrize(
    "url",
    [
        f"postgresql+psycopg://shopflow:{EXAMPLE_DB_PASSWORD}@db:5432/shopflow",
        f"postgresql+psycopg://shopflow:{EXAMPLE_DB_PASSWORD}@localhost/other",
    ],
)
def test_production_rejects_example_database_password(url):
    with pytest.raises(ValidationError, match="database password is still the example value"):
        _settings(ENVIRONMENT="production", SECRET_KEY=STRONG_KEY, DATABASE_URL=url)


def test_example_database_password_allowed_outside_production():
    url = f"postgresql+psycopg://shopflow:{EXAMPLE_DB_PASSWORD}@localhost:5432/shopflow"
    assert _settings(ENVIRONMENT="development", SECRET_KEY=STRONG_KEY, DATABASE_URL=url)


def test_production_accepts_real_secrets():
    settings = _settings(
        ENVIRONMENT="production",
        SECRET_KEY=STRONG_KEY,
        DATABASE_URL="postgresql+psycopg://shopflow:s3cr3t-Db_pass@db:5432/shopflow",
    )
    assert settings.ENVIRONMENT == "production"


# ---------- demo art and demo promo codes ----------


def test_demo_products_get_demo_art(db, configure):
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)

    images = dict(db.execute(select(Product.slug, Product.image_url)).all())
    assert images == {
        demo.slug: f"/images/products/{demo.slug}.svg" for demo in initial_data.DEMO_PRODUCTS
    }


def test_demo_art_backfilled_for_an_existing_catalog(db, configure, create_product):
    """A catalog seeded by an older version (no pictures) gets them on the next start."""
    old_demo = create_product(slug="vega-14")
    custom_picture = create_product(slug="boom-mini")
    custom_picture.image_url = "https://img.example.com/boom.png"
    not_demo = create_product(slug="my-own-product")
    db.commit()
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)
    initial_data.init_data(db)  # idempotent

    db.expire_all()
    assert db.get(Product, old_demo.id).image_url == "/images/products/vega-14.svg"
    assert db.get(Product, custom_picture.id).image_url == "https://img.example.com/boom.png"
    assert db.get(Product, not_demo.id).image_url is None


def test_no_demo_art_or_promo_codes_without_seed_flag(db, configure, create_product):
    product = create_product(slug="vega-14")
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=False)

    initial_data.init_data(db)

    db.expire_all()
    assert db.get(Product, product.id).image_url is None
    assert _count(db, PromoCode) == 0


def test_demo_promo_codes_seeded_once(db, configure, create_product):
    create_product()  # an existing catalog still gets the promo codes
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)
    initial_data.init_data(db)

    codes = {promo.code: promo for promo in db.scalars(select(PromoCode))}
    assert set(codes) == {"DEMO10", "WELCOME500", "SUMMER2025"}
    assert (codes["DEMO10"].discount_type, codes["DEMO10"].value) == ("percent", 10)
    assert (codes["WELCOME500"].value, codes["WELCOME500"].min_order_total) == (500, 3000)
    assert codes["SUMMER2025"].valid_until is not None


def test_demo_promo_codes_not_seeded_when_codes_exist(db, configure):
    db.add(PromoCode(code="MINE", discount_type="fixed", value=1))
    db.commit()
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)

    assert db.scalars(select(PromoCode.code)).all() == ["MINE"]


def test_demo_promo_codes_work_at_checkout(db, client, configure, create_user):
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)
    initial_data.init_data(db)
    create_user("buyer@example.com")
    headers = login(client, "buyer@example.com")
    product = db.scalar(select(Product).where(Product.slug == "boom-mini"))  # 4490.00
    client.post(f"{API}/cart/items", json={"product_id": product.id}, headers=headers)

    def check(code):
        return client.post(f"{API}/cart/promo-code/check", json={"code": code}, headers=headers)

    assert check("demo10").json()["total"] == "4041.00"
    assert check("WELCOME500").json()["total"] == "3990.00"
    assert check("summer2025").json()["detail"] == "Promo code has expired"


# ---------- demo specifications ----------


def test_demo_products_get_specifications(db, client, configure):
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)

    by_category: dict[str, set[tuple[str, ...]]] = {}
    for item in client.get(f"{API}/products", params={"size": 100}).json()["items"]:
        assert 4 <= len(item["specs"]) <= 7, item["slug"]
        assert item["specs"] == initial_data.demo_specs(item["slug"])
        names = tuple(spec["name"] for spec in item["specs"])
        by_category.setdefault(item["category"]["slug"], set()).add(names)
    # The same specification names within a category, so the comparison table lines up.
    assert all(len(names) == 1 for names in by_category.values()), by_category


def test_demo_specifications_are_valid_product_input():
    for demo in initial_data.DEMO_PRODUCTS:
        product = ProductCreate(
            name=demo.name, slug=demo.slug, price="1", specs=initial_data.demo_specs(demo.slug)
        )
        assert len(product.specs) == len(demo.specs) >= 4


def test_specifications_backfilled_without_overwriting_edits(db, configure, create_product):
    """A catalog seeded by an older version (no specifications) gets them on the next start."""
    old_demo = create_product(slug="vega-14")
    edited = create_product(slug="boom-mini")
    edited.specs = [{"name": "Цвет", "value": "Красный"}]
    not_demo = create_product(slug="my-own-product")
    db.commit()
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=True)

    initial_data.init_data(db)
    initial_data.init_data(db)  # idempotent

    db.expire_all()
    assert db.get(Product, old_demo.id).specs == initial_data.demo_specs("vega-14")
    assert db.get(Product, edited.id).specs == [{"name": "Цвет", "value": "Красный"}]
    assert db.get(Product, not_demo.id).specs == []


def test_no_specifications_backfill_without_seed_flag(db, configure, create_product):
    product = create_product(slug="vega-14")
    configure(FIRST_ADMIN_EMAIL=None, SEED_DEMO_DATA=False)

    initial_data.init_data(db)

    db.expire_all()
    assert db.get(Product, product.id).specs == []
