"""The shared demo admin: read-only everywhere, and never shown other people's personal data."""

import json
import re
from dataclasses import dataclass
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.core.privacy import HIDDEN, mask_email, mask_personal_data
from app.main import app
from app.models import CartItem, Order, OrderItem, OrderStatus, Product, PromoCode, Review, User
from tests.conftest import API, demo_login, login

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# Routes that change something without being logged in: the demo admin's token plays no role
# there. A new route that is neither authenticated nor listed here fails the test below.
PUBLIC_WRITE_ROUTES = {
    ("POST", f"{API}/auth/register"),
    ("POST", f"{API}/auth/login"),
    ("POST", f"{API}/auth/demo-login"),
    ("POST", f"{API}/auth/password-reset/request"),
    ("POST", f"{API}/auth/password-reset/confirm"),
}

# Distinctive personal data of a real customer and a real admin: none of it may ever reach the
# demo admin.
CUSTOMER_EMAIL = "ivan.petrov@mail.example.org"
CUSTOMER_NAME = "Иван Петрович Сидоров"
ADMIN_EMAIL = "real.admin@shop.example.org"
ADMIN_NAME = "Ольга Настоящая"
ADDRESS = "г. Тестоград, ул. Секретная, д. 13, кв. 37"
PHONE = "+7 900 555-44-33"
COMMENT = "Код домофона 4321, позвонить заранее"
PERSONAL_DATA = (CUSTOMER_EMAIL, CUSTOMER_NAME, ADMIN_EMAIL, ADMIN_NAME, ADDRESS, PHONE, COMMENT)


@dataclass
class World:
    customer: User
    real_admin: User
    product: Product
    order: Order
    review: Review
    promo: PromoCode


@pytest.fixture
def world(db, create_user, create_category, create_product) -> World:
    customer = create_user(CUSTOMER_EMAIL, full_name=CUSTOMER_NAME)
    real_admin = create_user(ADMIN_EMAIL, full_name=ADMIN_NAME, is_admin=True)
    product = create_product("Товар", category=create_category(), stock=10)
    order = Order(
        user_id=customer.id,
        status=OrderStatus.PENDING,
        total_amount=Decimal("100.00"),
        shipping_address=ADDRESS,
        contact_phone=PHONE,
        comment=COMMENT,
        items=[
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                unit_price=Decimal("100.00"),
                quantity=1,
            )
        ],
    )
    review = Review(product_id=product.id, user_id=customer.id, rating=5, text="Отличный товар")
    promo = PromoCode(code="DEMO10", discount_type="percent", value=Decimal("10"))
    db.add_all(
        [order, review, promo, CartItem(user_id=customer.id, product_id=product.id, quantity=1)]
    )
    db.commit()
    return World(customer, real_admin, product, order, review, promo)


def _path_values(world: World) -> dict[str, int | str]:
    return {
        "product_id": world.product.id,
        "category_id": world.product.category_id or 1,
        "order_id": world.order.id,
        "review_id": world.review.id,
        "promo_id": world.promo.id,
        "user_id": world.customer.id,
        "slug": world.product.slug,
    }


QUERY_PARAMS = {
    f"{API}/products/suggest": {"q": "Тов"},
    f"{API}/products/by-ids": {"ids": "1,2"},
}


def _api_routes() -> list[tuple[str, str]]:
    """(METHOD, path) of every API operation. Taken from the OpenAPI schema, which lists every
    API route (FastAPI keeps included routers nested, so app.routes is not a flat list)."""
    paths = app.openapi()["paths"]
    return sorted(
        (method.upper(), path) for path, operations in paths.items() for method in operations
    )


def _url(path: str, world: World) -> str:
    values = _path_values(world)
    return re.sub(r"\{(\w+)\}", lambda match: str(values[match.group(1)]), path)


# ---------- read-only ----------


def test_every_write_route_is_refused_for_the_demo_admin(client, db, world, demo_login_enabled):
    headers = demo_login(client, "admin")
    counts_before = _row_counts(db)
    checked = []

    for method, path in _api_routes():
        if method in SAFE_METHODS or (method, path) in PUBLIC_WRITE_ROUTES:
            continue
        response = client.request(method, _url(path, world), headers=headers)
        assert response.status_code == 403, (method, path, response.text)
        assert response.json() == {"detail": "Demo admin is read-only"}, (method, path)
        checked.append((method, path))

    # The walk really covered the admin and shopping routes.
    assert ("DELETE", f"{API}/products/{{product_id}}") in checked
    assert ("PUT", f"{API}/products/{{product_id}}/image") in checked
    assert ("PATCH", f"{API}/users/me") in checked
    assert ("POST", f"{API}/orders") in checked
    assert ("POST", f"{API}/cart/items") in checked
    assert ("PUT", f"{API}/favorites/{{product_id}}") in checked
    assert len(checked) >= 25
    assert _row_counts(db) == counts_before


def test_unauthenticated_write_routes_are_exactly_the_public_ones(client, world):
    public = set()
    for method, path in _api_routes():
        if method in SAFE_METHODS:
            continue
        response = client.request(method, _url(path, world))
        if response.status_code != 401:
            public.add((method, path))
    assert public == PUBLIC_WRITE_ROUTES


def test_demo_admin_is_refused_even_with_a_valid_body(client, db, world, demo_login_enabled):
    headers = demo_login(client, "admin")

    response = client.patch(
        f"{API}/products/{world.product.id}", json={"price": "1.00"}, headers=headers
    )
    assert response.status_code == 403
    response = client.post(
        f"{API}/categories", json={"name": "Новая", "slug": "new"}, headers=headers
    )
    assert response.status_code == 403
    response = client.patch(
        f"{API}/users/{world.customer.id}", json={"is_admin": True}, headers=headers
    )
    assert response.status_code == 403

    db.expire_all()
    assert db.get(Product, world.product.id).price == Decimal("100.00")
    assert db.get(User, world.customer.id).is_admin is False


def test_real_admins_are_not_read_only(client, world, admin_headers):
    response = client.post(
        f"{API}/categories", json={"name": "Новая", "slug": "new"}, headers=admin_headers
    )
    assert response.status_code == 201


def _row_counts(db) -> dict[str, int]:
    db.expire_all()
    models = (User, Product, Order, Review, PromoCode, CartItem)
    return {model.__name__: db.scalar(select(func.count()).select_from(model)) for model in models}


# ---------- personal data ----------


def test_demo_admin_never_receives_personal_data(client, world, demo_login_enabled):
    headers = demo_login(client, "admin")
    bodies = {}

    for method, path in _api_routes():
        if method != "GET":
            continue
        url = _url(path, world)
        response = client.get(url, params=QUERY_PARAMS.get(path), headers=headers)
        assert response.status_code in (200, 404), (path, response.text)  # 404: no image
        bodies[path] = response.text
        for secret in PERSONAL_DATA:
            assert secret not in response.text, (path, secret)

    # Masked, not just missing: the pages still show the shape of the data.
    users = json.loads(bodies[f"{API}/users"])["items"]
    customer = next(item for item in users if item["id"] == world.customer.id)
    assert (customer["email"], customer["full_name"]) == ("i***@m***.org", HIDDEN)
    order = json.loads(bodies[f"{API}/orders/all"])["items"][0]
    assert (order["shipping_address"], order["contact_phone"], order["comment"]) == (
        HIDDEN,
        HIDDEN,
        HIDDEN,
    )
    assert order["total_amount"] == "100.00"  # business data stays
    review = json.loads(bodies[f"{API}/reviews"])["items"][0]
    assert (review["author_email"], review["author_name"]) == ("i***@m***.org", HIDDEN)
    assert review["text"] == "Отличный товар"


def test_demo_accounts_are_shown_as_they_are(client, world, demo_login_enabled):
    shopper = client.get(f"{API}/users/me", headers=demo_login(client)).json()
    headers = demo_login(client, "admin")

    me = client.get(f"{API}/users/me", headers=headers).json()
    assert (me["email"], me["full_name"]) == ("demo-admin@example.com", "Демо-администратор")
    users = client.get(f"{API}/users", headers=headers).json()["items"]
    listed = next(item for item in users if item["id"] == shopper["id"])
    assert (listed["email"], listed["full_name"]) == (shopper["email"], "Демо-покупатель")
    detail = client.get(f"{API}/users/{shopper['id']}", headers=headers).json()
    assert detail["email"] == shopper["email"]


def test_orders_of_demo_shoppers_are_masked_too(client, world, demo_login_enabled):
    # Demo shoppers are real visitors: whatever they typed at checkout stays private.
    shopper = demo_login(client)
    client.post(f"{API}/cart/items", json={"product_id": world.product.id}, headers=shopper)
    created = client.post(
        f"{API}/orders",
        json={"shipping_address": "Мой настоящий адрес, 5", "contact_phone": "+7 999 000-00-00"},
        headers=shopper,
    ).json()
    headers = demo_login(client, "admin")

    order = client.get(f"{API}/orders/{created['id']}", headers=headers).json()

    assert (order["shipping_address"], order["contact_phone"], order["comment"]) == (
        HIDDEN,
        HIDDEN,
        None,
    )


def test_real_admin_sees_everything(client, world, admin_headers):
    users = client.get(f"{API}/users", headers=admin_headers).text
    orders = client.get(f"{API}/orders/all", headers=admin_headers).text
    reviews = client.get(f"{API}/reviews", headers=admin_headers).text
    for secret in (CUSTOMER_EMAIL, CUSTOMER_NAME):
        assert secret in users
    for secret in (ADDRESS, PHONE, COMMENT):
        assert secret in orders
    assert CUSTOMER_EMAIL in reviews


def test_customers_see_their_own_data(client, world):
    headers = login(client, CUSTOMER_EMAIL)
    assert CUSTOMER_EMAIL in client.get(f"{API}/users/me", headers=headers).text
    assert ADDRESS in client.get(f"{API}/orders", headers=headers).text


def test_masked_response_has_a_correct_content_length(client, world, demo_login_enabled):
    response = client.get(f"{API}/users", headers=demo_login(client, "admin"))
    assert int(response.headers["content-length"]) == len(response.content)
    assert response.headers["content-type"].startswith("application/json")


@pytest.mark.parametrize(
    ("email", "masked"),
    [
        ("ivan.petrov@gmail.com", "i***@g***.com"),
        ("a@b.co.uk", "a***@b***.uk"),
        ("user@localhost", "u***@l***"),
        ("not-an-email", "***"),
        ("@example.com", "***"),
    ],
)
def test_mask_email(email, masked):
    assert mask_email(email) == masked


def test_mask_personal_data_rules():
    document = {
        "items": [
            {"email": "a@b.com", "full_name": "Real Name", "is_demo": False, "id": 1},
            {"email": "demo-x@example.com", "full_name": "Демо", "is_demo": True},
            {"shipping_address": "addr", "contact_phone": None, "comment": "", "total": "1.00"},
        ],
        "nested": {"author_email": "x@y.org", "author_name": "Name", "text": "kept"},
    }
    assert mask_personal_data(document) == {
        "items": [
            {"email": "a***@b***.com", "full_name": HIDDEN, "is_demo": False, "id": 1},
            {"email": "demo-x@example.com", "full_name": "Демо", "is_demo": True},
            {"shipping_address": HIDDEN, "contact_phone": None, "comment": "", "total": "1.00"},
        ],
        "nested": {"author_email": "x***@y***.org", "author_name": HIDDEN, "text": "kept"},
    }
