"""Initial data: the first administrator and an optional demo catalog.

Usage::

    python -m app.initial_data

The script is idempotent and is run by the Docker entrypoint on every container start
(after ``alembic upgrade head``):

* ``FIRST_ADMIN_EMAIL`` / ``FIRST_ADMIN_PASSWORD`` only bootstrap an EMPTY shop. As soon as any
  administrator exists they are ignored, so rights revoked through the API are never granted
  back on a restart (the read-only demo admin does not count: it cannot run the shop). While
  there is no administrator yet:

  - if no user has that email, the admin is created with ``FIRST_ADMIN_PASSWORD``;
  - an existing user with that email is promoted only if ``FIRST_ADMIN_PASSWORD`` is that
    account's password (registration is open and emails are not verified, so anybody could
    have registered the address first). Otherwise a warning is logged and nothing changes.

* if ``SEED_DEMO_DATA`` is true:

  - and there are no products yet, demo categories and products are inserted;
  - demo products without a picture get their demo art (``/images/products/<slug>.svg``, static
    files of the storefront). This also upgrades catalogs seeded by an older version;
  - demo products without specifications get their demo specifications (fictional, for the
    comparison table). Specifications an admin has entered are never overwritten;
  - demo categories, products and past orders without English texts get them
    (``app.demo_texts_en``), but only next to the original Russian text: a renamed product keeps
    the name its admin gave it in both languages;
  - and there are no promo codes yet, the demo promo codes are inserted (fictional discounts
    on fictional goods).
"""

import logging
from datetime import UTC, datetime
from decimal import Decimal
from typing import NamedTuple

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import Text, cast, exists, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import BCRYPT_MAX_BYTES, hash_password, verify_password
from app.db.session import SessionLocal
from app.demo_texts_en import CATEGORIES_EN, PRODUCTS_EN, SPEC_TEXTS_EN, EnglishTexts
from app.models import Category, DiscountType, OrderItem, Product, PromoCode, User

logger = logging.getLogger("app.initial_data")

MIN_ADMIN_PASSWORD_LENGTH = 8
# The placeholder from .env.example is public: never create a production admin with it.
EXAMPLE_ADMIN_PASSWORD = "change-me-admin-password"


class InitialDataError(Exception):
    """Invalid initial-data configuration (reported without a traceback)."""


class DemoCategory(NamedTuple):
    name: str
    slug: str
    description: str


class DemoProduct(NamedTuple):
    category_slug: str
    name: str
    slug: str
    price: Decimal
    stock: int
    description: str
    # (name, value) rows of the comparison table; the names are the same within a category.
    specs: tuple[tuple[str, str], ...] = ()


DEMO_CATEGORIES: tuple[DemoCategory, ...] = (
    DemoCategory("Смартфоны", "smartphones", "Смартфоны на любой бюджет."),
    DemoCategory("Ноутбуки", "laptops", "Ноутбуки для работы, учёбы и игр."),
    DemoCategory("Аудио", "audio", "Наушники и портативная акустика."),
    DemoCategory("Умный дом", "smart-home", "Устройства для умного дома."),
)

DEMO_PRODUCTS: tuple[DemoProduct, ...] = (
    DemoProduct(
        "smartphones",
        "Смартфон Nova X 128 ГБ",
        "nova-x-128gb",
        Decimal("24990.00"),
        25,
        'Экран 6,5" AMOLED 120 Гц, 8 ГБ ОЗУ, 128 ГБ памяти, аккумулятор 5000 мА·ч.',
        (
            ("Экран", '6,5" AMOLED, 120 Гц'),
            ("Процессор", "8 ядер, до 2,4 ГГц"),
            ("Оперативная память", "8 ГБ"),
            ("Встроенная память", "128 ГБ"),
            ("Основная камера", "50 Мп"),
            ("Аккумулятор", "5000 мА·ч"),
            ("Вес", "189 г"),
        ),
    ),
    DemoProduct(
        "smartphones",
        "Смартфон Nova X Pro 256 ГБ",
        "nova-x-pro-256gb",
        Decimal("39990.00"),
        12,
        "Флагманская камера 200 Мп, 12 ГБ ОЗУ, 256 ГБ памяти, быстрая зарядка 67 Вт.",
        (
            ("Экран", '6,7" AMOLED, 120 Гц'),
            ("Процессор", "8 ядер, до 3,0 ГГц"),
            ("Оперативная память", "12 ГБ"),
            ("Встроенная память", "256 ГБ"),
            ("Основная камера", "200 Мп"),
            ("Аккумулятор", "5000 мА·ч, зарядка 67 Вт"),
            ("Вес", "205 г"),
        ),
    ),
    DemoProduct(
        "smartphones",
        "Смартфон Lumen S 64 ГБ",
        "lumen-s-64gb",
        Decimal("12490.00"),
        40,
        'Компактный смартфон с экраном 6,1", NFC и двумя SIM-картами.',
        (
            ("Экран", '6,1" IPS, 60 Гц'),
            ("Процессор", "8 ядер, до 2,0 ГГц"),
            ("Оперативная память", "4 ГБ"),
            ("Встроенная память", "64 ГБ"),
            ("Основная камера", "13 Мп"),
            ("Аккумулятор", "4000 мА·ч"),
            ("Вес", "168 г"),
        ),
    ),
    DemoProduct(
        "laptops",
        "Ноутбук Vega 14",
        "vega-14",
        Decimal("64990.00"),
        8,
        'Лёгкий ноутбук 1,2 кг: 14" IPS, 16 ГБ ОЗУ, SSD 512 ГБ, до 12 часов работы.',
        (
            ("Экран", '14" IPS, 1920×1200'),
            ("Процессор", "8 ядер, до 4,4 ГГц"),
            ("Оперативная память", "16 ГБ"),
            ("Накопитель", "SSD 512 ГБ"),
            ("Видеокарта", "Встроенная"),
            ("Время работы", "До 12 часов"),
            ("Вес", "1,2 кг"),
        ),
    ),
    DemoProduct(
        "laptops",
        "Ноутбук Vega Pro 16",
        "vega-pro-16",
        Decimal("119990.00"),
        5,
        '16" экран 2.5K, 32 ГБ ОЗУ, SSD 1 ТБ, алюминиевый корпус.',
        (
            ("Экран", '16" IPS, 2560×1600'),
            ("Процессор", "12 ядер, до 4,8 ГГц"),
            ("Оперативная память", "32 ГБ"),
            ("Накопитель", "SSD 1 ТБ"),
            ("Видеокарта", "Встроенная"),
            ("Время работы", "До 10 часов"),
            ("Вес", "1,9 кг"),
        ),
    ),
    DemoProduct(
        "laptops",
        "Игровой ноутбук Orion 15",
        "orion-15",
        Decimal("94990.00"),
        0,
        '15,6" 165 Гц, дискретная видеокарта, 16 ГБ ОЗУ, SSD 1 ТБ. Временно нет в наличии.',
        (
            ("Экран", '15,6" IPS, 165 Гц'),
            ("Процессор", "8 ядер, до 4,6 ГГц"),
            ("Оперативная память", "16 ГБ"),
            ("Накопитель", "SSD 1 ТБ"),
            ("Видеокарта", "Дискретная, 8 ГБ"),
            ("Время работы", "До 5 часов"),
            ("Вес", "2,3 кг"),
        ),
    ),
    DemoProduct(
        "audio",
        "Беспроводные наушники Wave TWS",
        "wave-tws",
        Decimal("7990.00"),
        60,
        "Активное шумоподавление, до 30 часов работы с кейсом, защита IPX4.",
        (
            ("Тип", "Внутриканальные, беспроводные (TWS)"),
            ("Подключение", "Bluetooth 5.3"),
            ("Время работы", "До 30 часов с кейсом"),
            ("Шумоподавление", "Активное"),
            ("Защита от воды", "IPX4"),
            ("Вес", "48 г с кейсом"),
        ),
    ),
    DemoProduct(
        "audio",
        "Накладные наушники Bassline 700",
        "bassline-700",
        Decimal("12990.00"),
        18,
        "Bluetooth 5.3, мощный бас, складная конструкция, до 50 часов работы.",
        (
            ("Тип", "Накладные, складные"),
            ("Подключение", "Bluetooth 5.3, кабель 3,5 мм"),
            ("Время работы", "До 50 часов"),
            ("Шумоподавление", "Пассивное"),
            ("Защита от воды", "Нет"),
            ("Вес", "220 г"),
        ),
    ),
    DemoProduct(
        "audio",
        "Портативная колонка Boom Mini",
        "boom-mini",
        Decimal("4490.00"),
        35,
        "Компактная колонка 10 Вт с защитой от воды IP67.",
        (
            ("Тип", "Портативная колонка, 10 Вт"),
            ("Подключение", "Bluetooth 5.3"),
            ("Время работы", "До 12 часов"),
            ("Шумоподавление", "Нет"),
            ("Защита от воды", "IP67"),
            ("Вес", "290 г"),
        ),
    ),
    DemoProduct(
        "smart-home",
        "Умная колонка Domo Voice",
        "domo-voice",
        Decimal("5990.00"),
        30,
        "Голосовой ассистент, управление умным домом, музыка и будильники.",
        (
            ("Тип", "Умная колонка с голосовым ассистентом"),
            ("Подключение", "Wi-Fi 2,4/5 ГГц, Bluetooth 5.0"),
            ("Питание", "От сети, адаптер 15 Вт"),
            ("Управление", "Голосом и из приложения"),
            ("Вес", "450 г"),
        ),
    ),
    DemoProduct(
        "smart-home",
        "Умная лампа Lumi E27",
        "lumi-e27",
        Decimal("990.00"),
        100,
        "Wi-Fi лампа E27, 16 млн цветов, регулировка яркости и расписания.",
        (
            ("Тип", "Умная лампа E27, 9 Вт, 16 млн цветов"),
            ("Подключение", "Wi-Fi 2,4 ГГц"),
            ("Питание", "От сети 220 В"),
            ("Управление", "Приложение, расписания, голосовые команды"),
            ("Вес", "60 г"),
        ),
    ),
    DemoProduct(
        "smart-home",
        "Умная розетка Plug Wi-Fi",
        "plug-wifi",
        Decimal("1290.00"),
        75,
        "Управление питанием со смартфона, таймеры и учёт энергопотребления.",
        (
            ("Тип", "Умная розетка, до 16 А"),
            ("Подключение", "Wi-Fi 2,4 ГГц"),
            ("Питание", "От сети 220 В"),
            ("Управление", "Приложение, таймеры, учёт энергопотребления"),
            ("Вес", "85 г"),
        ),
    ),
)


DEMO_PRODUCT_SLUGS = frozenset(demo.slug for demo in DEMO_PRODUCTS)
_DEMO_SPECS = {demo.slug: demo.specs for demo in DEMO_PRODUCTS}
# Static pictures of the demo products, shipped with the storefront (frontend/public).
DEMO_IMAGE_DIR = "/images/products"


def demo_image_url(slug: str) -> str | None:
    """The demo art for a demo product's slug, None for any other product."""
    return f"{DEMO_IMAGE_DIR}/{slug}.svg" if slug in DEMO_PRODUCT_SLUGS else None


def demo_specs(slug: str) -> list[dict[str, str]]:
    """The demo specifications of a demo product's slug ([] for any other product), in both
    languages."""
    return [
        {
            "name": name,
            "value": value,
            "name_en": SPEC_TEXTS_EN[name],
            "value_en": SPEC_TEXTS_EN[value],
        }
        for name, value in _DEMO_SPECS.get(slug, ())
    ]


class DemoPromoCode(NamedTuple):
    code: str
    description: str
    discount_type: DiscountType
    value: Decimal
    min_order_total: Decimal = Decimal("0.00")
    valid_from: datetime | None = None
    valid_until: datetime | None = None


DEMO_PROMO_CODES: tuple[DemoPromoCode, ...] = (
    DemoPromoCode(
        "DEMO10",
        "Демо-скидка 10% на любой заказ (товары вымышленные, оплаты нет)",
        DiscountType.PERCENT,
        Decimal("10"),
    ),
    DemoPromoCode(
        "WELCOME500",
        "Демо-скидка 500 ₽ на заказ от 3000 ₽ (товары вымышленные, оплаты нет)",
        DiscountType.FIXED,
        Decimal("500"),
        min_order_total=Decimal("3000"),
    ),
    DemoPromoCode(
        "SUMMER2025",
        "Пример истёкшего промокода: действовал летом 2025 года",
        DiscountType.PERCENT,
        Decimal("15"),
        valid_from=datetime(2025, 6, 1, tzinfo=UTC),
        valid_until=datetime(2025, 9, 1, tzinfo=UTC),
    ),
)


def _validated_admin_credentials(email: str, password: str) -> tuple[str, str]:
    normalized_email = email.strip().lower()
    try:
        TypeAdapter(EmailStr).validate_python(normalized_email)
    except ValidationError as exc:
        raise InitialDataError(
            f"FIRST_ADMIN_EMAIL is not a valid email: {normalized_email!r}"
        ) from exc

    password_bytes = len(password.encode("utf-8"))
    if len(password) < MIN_ADMIN_PASSWORD_LENGTH or password_bytes > BCRYPT_MAX_BYTES:
        raise InitialDataError(
            f"FIRST_ADMIN_PASSWORD must be at least {MIN_ADMIN_PASSWORD_LENGTH} characters "
            f"and at most {BCRYPT_MAX_BYTES} bytes long"
        )
    return normalized_email, password


def ensure_first_admin(db: Session) -> None:
    """Bootstrap the first admin from settings while the shop has no administrator at all."""
    if not settings.FIRST_ADMIN_EMAIL or not settings.FIRST_ADMIN_PASSWORD:
        logger.info("FIRST_ADMIN_EMAIL/FIRST_ADMIN_PASSWORD are not set: skipping admin creation")
        return

    email, password = _validated_admin_credentials(
        settings.FIRST_ADMIN_EMAIL, settings.FIRST_ADMIN_PASSWORD
    )
    # The demo admin (app.services.demo) is read-only: it must not stand in for a real one.
    if db.scalar(select(exists().where(User.is_admin.is_(True), User.is_demo.is_(False)))):
        # Admins are managed through the API from now on. In particular, an account whose
        # admin rights were revoked must not get them back on the next container start.
        logger.info("An administrator already exists: FIRST_ADMIN_* settings are not used")
        return

    if settings.ENVIRONMENT != "test" and password == EXAMPLE_ADMIN_PASSWORD:
        raise InitialDataError(
            "FIRST_ADMIN_PASSWORD is still the example value from .env.example: "
            "set a real password before the first start"
        )

    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None:
        db.add(
            User(
                email=email,
                hashed_password=hash_password(password),
                full_name="Administrator",
                is_admin=True,
                is_active=True,
            )
        )
        db.commit()
        logger.info("Created first admin user %s", email)
    elif verify_password(password, user.hashed_password):
        # The operator knows this account's password, so it is theirs: promote it.
        user.is_admin = True
        db.commit()
        logger.warning("Existing user %s promoted to admin (its password matched)", email)
    else:
        # Not an error: failing here would make the api container restart-loop, i.e. anyone
        # who registers the configured email first could take the shop down.
        logger.warning(
            "User %s already exists but FIRST_ADMIN_PASSWORD is not its password: refusing to "
            "make it an admin. Use another FIRST_ADMIN_EMAIL, or promote the account manually "
            "if it really is yours.",
            email,
        )


def _get_or_create_category(db: Session, demo: DemoCategory) -> Category:
    category = db.scalar(
        select(Category).where(or_(Category.slug == demo.slug, Category.name == demo.name))
    )
    if category is None:
        english = CATEGORIES_EN[demo.slug]
        category = Category(
            name=demo.name,
            slug=demo.slug,
            description=demo.description,
            name_en=english.name,
            description_en=english.description,
        )
        db.add(category)
        db.flush()
    return category


def seed_demo_data(db: Session) -> None:
    """Insert the demo catalog if enabled and the shop has no products yet."""
    if not settings.SEED_DEMO_DATA:
        logger.info("SEED_DEMO_DATA is disabled: skipping demo catalog")
        return

    products_count = db.scalar(select(func.count()).select_from(Product)) or 0
    if products_count > 0:
        logger.info("Catalog already has %d product(s): skipping demo catalog", products_count)
        return

    categories = {demo.slug: _get_or_create_category(db, demo) for demo in DEMO_CATEGORIES}
    db.add_all(
        Product(
            name=demo.name,
            slug=demo.slug,
            description=demo.description,
            name_en=PRODUCTS_EN[demo.slug].name,
            description_en=PRODUCTS_EN[demo.slug].description,
            price=demo.price,
            stock=demo.stock,
            is_active=True,
            image_url=demo_image_url(demo.slug),
            category_id=categories[demo.category_slug].id,
            specs=demo_specs(demo.slug),
        )
        for demo in DEMO_PRODUCTS
    )
    db.commit()
    logger.info(
        "Demo catalog created: %d products in %d categories", len(DEMO_PRODUCTS), len(categories)
    )


def backfill_demo_images(db: Session) -> None:
    """Give demo products that have no picture their demo art (idempotent)."""
    if not settings.SEED_DEMO_DATA:
        return
    updated = 0
    for slug in sorted(DEMO_PRODUCT_SLUGS):
        result = db.execute(
            update(Product)
            .where(Product.slug == slug, Product.image_url.is_(None))
            .values(image_url=demo_image_url(slug))
            .execution_options(synchronize_session=False)
        )
        updated += result.rowcount  # type: ignore[attr-defined]
    db.commit()
    if updated:
        logger.info("Demo art set for %d demo product(s)", updated)


def backfill_demo_specs(db: Session) -> None:
    """Give demo products that have no specifications their demo specifications (idempotent).

    Only products whose specifications are still empty are touched (a compare-and-set, so an
    admin's edit is never overwritten). This also fills in catalogs seeded by older versions.
    """
    if not settings.SEED_DEMO_DATA:
        return
    updated = 0
    for slug in sorted(DEMO_PRODUCT_SLUGS):
        result = db.execute(
            update(Product)
            .where(Product.slug == slug, cast(Product.specs, Text) == "[]")
            .values(specs=demo_specs(slug))
            .execution_options(synchronize_session=False)
        )
        updated += result.rowcount  # type: ignore[attr-defined]
    db.commit()
    if updated:
        logger.info("Demo specifications set for %d demo product(s)", updated)


def _translate(
    item: Product | Category, demo: DemoProduct | DemoCategory, english: EnglishTexts
) -> None:
    if item.name_en is None and item.name == demo.name:
        item.name_en = english.name
    if item.description_en is None and item.description == demo.description:
        item.description_en = english.description


def _translated_specs(specs: list[dict[str, str]], slug: str) -> list[dict[str, str]]:
    """``specs`` with the English texts of the rows that are still the demo ones."""
    known = {(spec["name"], spec["value"]): spec for spec in demo_specs(slug)}
    return [
        spec
        if spec.get("name_en") or spec.get("value_en")
        else known.get((spec["name"], spec["value"]), spec)
        for spec in specs
    ]


def backfill_demo_translations(db: Session) -> None:
    """Give the demo catalog of an older version its English texts (idempotent).

    Only texts that are missing, and only where the Russian text is still the demo one: what an
    admin has written is neither overwritten nor paired with a translation of something else.
    """
    if not settings.SEED_DEMO_DATA:
        return
    categories = {demo.slug: demo for demo in DEMO_CATEGORIES}
    for category in db.scalars(select(Category).where(Category.slug.in_(categories))):
        _translate(category, categories[category.slug], CATEGORIES_EN[category.slug])

    products = {demo.slug: demo for demo in DEMO_PRODUCTS}
    for product in db.scalars(select(Product).where(Product.slug.in_(products))):
        _translate(product, products[product.slug], PRODUCTS_EN[product.slug])
        specs = _translated_specs(product.specs, product.slug)
        if specs != product.specs:
            product.specs = specs
    updated = len(db.dirty)

    # Orders keep a snapshot of the name, so they need the translation of that name.
    for demo in DEMO_PRODUCTS:
        db.execute(
            update(OrderItem)
            .where(OrderItem.product_name == demo.name, OrderItem.product_name_en.is_(None))
            .values(product_name_en=PRODUCTS_EN[demo.slug].name)
            .execution_options(synchronize_session=False)
        )
    db.commit()
    if updated:
        logger.info("English texts set for %d demo product(s) and categories", updated)


def seed_demo_promo_codes(db: Session) -> None:
    """Insert the demo promo codes if enabled and there are no promo codes yet."""
    if not settings.SEED_DEMO_DATA:
        return
    if db.scalar(select(exists().select_from(PromoCode))):
        return
    db.add_all(PromoCode(**demo._asdict(), is_active=True) for demo in DEMO_PROMO_CODES)
    db.commit()
    logger.info("Demo promo codes created: %s", ", ".join(demo.code for demo in DEMO_PROMO_CODES))


def init_data(db: Session) -> None:
    ensure_first_admin(db)
    seed_demo_data(db)
    backfill_demo_images(db)
    backfill_demo_specs(db)
    backfill_demo_translations(db)
    seed_demo_promo_codes(db)


def main() -> None:
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )
    logger.info("Loading initial data")
    try:
        with SessionLocal() as db:
            init_data(db)
    except InitialDataError as exc:
        logger.error("%s", exc)
        raise SystemExit(1) from None
    logger.info("Initial data is ready")


if __name__ == "__main__":
    main()
