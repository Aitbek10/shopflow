"""Protection of stock and orders: pending-order limit and expiry (SEC-5), checkout only removes
the cart rows it ordered (BL-1), totals/stock that do not fit the columns (BL-5)."""

import logging
import time
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, update

from app import main
from app.core.config import settings
from app.models import CartItem, Order, OrderItem, OrderStatus, Product
from app.schemas.common import MAX_INT32
from app.services import orders as order_service
from tests.conftest import API, TestingSessionLocal, login

CART = f"{API}/cart"
ORDERS = f"{API}/orders"
ADDRESS = "221B Baker Street, London"


def add_to_cart(client, headers, product, quantity: int = 1) -> None:
    response = client.post(
        f"{CART}/items", json={"product_id": product.id, "quantity": quantity}, headers=headers
    )
    assert response.status_code == 200, response.text


def checkout(client, headers):
    return client.post(ORDERS, json={"shipping_address": ADDRESS}, headers=headers)


def place_order(client, headers, product, quantity: int = 1) -> dict:
    add_to_cart(client, headers, product, quantity)
    response = checkout(client, headers)
    assert response.status_code == 201, response.text
    return response.json()


def stock_of(db, product) -> int:
    db.expire_all()
    return db.scalar(select(Product.stock).where(Product.id == product.id))


def status_of(db, order_id: int) -> str:
    db.expire_all()
    return db.scalar(select(Order.status).where(Order.id == order_id))


def make_old(db, order_id: int, *, hours: int) -> None:
    db.execute(
        update(Order)
        .where(Order.id == order_id)
        .values(created_at=datetime.now(UTC) - timedelta(hours=hours))
    )
    db.commit()


@pytest.fixture
def other_headers(client, create_user) -> dict[str, str]:
    create_user("other@example.com")
    return login(client, "other@example.com")


# ---------- limit on unpaid orders (SEC-5) ----------


def test_pending_orders_per_user_are_limited(client, db, user_headers, create_product):
    product = create_product(stock=100)
    for _ in range(settings.MAX_PENDING_ORDERS_PER_USER):
        place_order(client, user_headers, product, 10)
    add_to_cart(client, user_headers, product, 10)

    response = checkout(client, user_headers)

    assert response.status_code == 409
    assert "unpaid order" in response.json()["detail"]
    assert stock_of(db, product) == 100 - 10 * settings.MAX_PENDING_ORDERS_PER_USER
    assert len(client.get(CART, headers=user_headers).json()["items"]) == 1  # cart kept


def test_cancelled_and_paid_orders_do_not_count(
    client, db, user_headers, admin_headers, create_product
):
    product = create_product(stock=100)
    orders = [place_order(client, user_headers, product) for _ in range(3)]
    client.post(f"{ORDERS}/{orders[0]['id']}/cancel", headers=user_headers)
    client.patch(
        f"{ORDERS}/{orders[1]['id']}/status", json={"status": "paid"}, headers=admin_headers
    )

    place_order(client, user_headers, product)
    place_order(client, user_headers, product)


def test_pending_limit_is_per_user(client, user_headers, other_headers, create_product):
    product = create_product(stock=100)
    for _ in range(3):
        place_order(client, user_headers, product)

    place_order(client, other_headers, product)


def test_pending_limit_can_be_disabled(client, monkeypatch, user_headers, create_product):
    monkeypatch.setattr(settings, "MAX_PENDING_ORDERS_PER_USER", 0)
    product = create_product(stock=100)

    for _ in range(5):
        place_order(client, user_headers, product)


# ---------- expiry of unpaid orders (SEC-5) ----------


def test_stale_pending_orders_are_cancelled_and_restocked(
    client, db, user_headers, admin_headers, create_product
):
    product = create_product(stock=50)
    stale = place_order(client, user_headers, product, 10)
    fresh = place_order(client, user_headers, product, 5)
    paid = place_order(client, user_headers, product, 7)
    client.patch(f"{ORDERS}/{paid['id']}/status", json={"status": "paid"}, headers=admin_headers)
    make_old(db, stale["id"], hours=25)
    make_old(db, paid["id"], hours=25)

    assert order_service.expire_stale_orders(db) == 1
    assert order_service.expire_stale_orders(db) == 0  # idempotent: stock restored once

    assert status_of(db, stale["id"]) == OrderStatus.CANCELLED
    assert status_of(db, fresh["id"]) == OrderStatus.PENDING
    assert status_of(db, paid["id"]) == OrderStatus.PAID
    assert stock_of(db, product) == 50 - 5 - 7


def test_stock_held_by_abandoned_orders_comes_back(
    client, db, user_headers, other_headers, create_product
):
    """An account that grabbed all stock and never paid cannot block other customers for long."""
    product = create_product(stock=100)
    hoarded = place_order(client, other_headers, product, 100)
    blocked = client.post(
        f"{CART}/items", json={"product_id": product.id, "quantity": 30}, headers=user_headers
    )
    assert blocked.status_code == 400  # "Not enough stock"
    make_old(db, hoarded["id"], hours=48)

    order_service.expire_stale_orders(db)  # what the background job does

    place_order(client, user_headers, product, 30)
    assert status_of(db, hoarded["id"]) == OrderStatus.CANCELLED
    assert stock_of(db, product) == 70


def test_checkout_itself_expires_stale_orders_first(
    client, db, user, user_headers, other_headers, create_product
):
    product = create_product(stock=100)
    hoarded = place_order(client, other_headers, product, 100)
    make_old(db, hoarded["id"], hours=48)
    # The item was put into the cart while it was still in stock.
    db.execute(insert(CartItem).values(user_id=user.id, product_id=product.id, quantity=30))
    db.commit()

    response = checkout(client, user_headers)

    assert response.status_code == 201, response.text
    assert status_of(db, hoarded["id"]) == OrderStatus.CANCELLED
    assert stock_of(db, product) == 70


def test_own_stale_orders_do_not_count_towards_the_limit(client, db, user_headers, create_product):
    product = create_product(stock=100)
    orders = [place_order(client, user_headers, product) for _ in range(3)]
    make_old(db, orders[0]["id"], hours=48)

    place_order(client, user_headers, product)

    assert status_of(db, orders[0]["id"]) == OrderStatus.CANCELLED


def test_expiry_can_be_disabled(client, db, monkeypatch, user_headers, create_product):
    monkeypatch.setattr(settings, "PENDING_ORDER_TTL_MINUTES", 0)
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 2)
    make_old(db, order["id"], hours=24 * 365)

    assert order_service.expire_stale_orders(db) == 0
    assert status_of(db, order["id"]) == OrderStatus.PENDING


def test_ttl_is_configurable(client, db, monkeypatch, user_headers, create_product):
    monkeypatch.setattr(settings, "PENDING_ORDER_TTL_MINUTES", 30)
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 2)
    make_old(db, order["id"], hours=1)

    assert order_service.expire_stale_orders(db) == 1


def test_expiry_errors_are_logged_not_raised(caplog):
    def broken_session_factory():
        raise RuntimeError("database is down")

    with caplog.at_level(logging.ERROR, logger="app.services.orders"):
        assert order_service.run_expiry_once(broken_session_factory) == 0
    assert "Expiring unpaid orders failed" in caplog.text


def test_background_expiry_runs_while_the_app_is_up(
    client, db, monkeypatch, user_headers, create_product
):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 4)
    make_old(db, order["id"], hours=48)
    monkeypatch.setattr(settings, "ORDER_EXPIRY_INTERVAL_SECONDS", 1)
    monkeypatch.setattr(main, "SessionLocal", TestingSessionLocal)

    with TestClient(main.app):  # a second app lifespan, now with the background job enabled
        time.sleep(1.6)

    assert status_of(db, order["id"]) == OrderStatus.CANCELLED
    assert stock_of(db, product) == 10


# ---------- checkout deletes only what it ordered (BL-1) ----------


def test_item_added_during_checkout_stays_in_cart(
    client, db, monkeypatch, user, user_headers, create_product
):
    ordered = create_product(stock=10)
    added_later = create_product(stock=10)
    add_to_cart(client, user_headers, ordered, 1)
    original_reserve = order_service._reserve_stock

    def reserve_while_another_tab_adds_an_item(session, cart_item):
        # Simulates a POST /cart/items that commits after checkout read the cart.
        session.execute(
            insert(CartItem).values(user_id=user.id, product_id=added_later.id, quantity=3)
        )
        return original_reserve(session, cart_item)

    monkeypatch.setattr(order_service, "_reserve_stock", reserve_while_another_tab_adds_an_item)

    response = checkout(client, user_headers)

    assert response.status_code == 201, response.text
    assert [item["product_id"] for item in response.json()["items"]] == [ordered.id]
    cart = client.get(CART, headers=user_headers).json()["items"]
    assert [(item["product_id"], item["quantity"]) for item in cart] == [(added_later.id, 3)]
    assert stock_of(db, added_later) == 10


# ---------- values that do not fit the columns (BL-5) ----------


def test_large_order_total_fits(client, db, user_headers, create_product):
    """100 x 99,999,999.99 twice overflowed NUMERIC(12, 2) on PostgreSQL (500)."""
    expensive = [create_product(price="99999999.99", stock=100) for _ in range(2)]
    for product in expensive:
        add_to_cart(client, user_headers, product, 100)

    response = checkout(client, user_headers)

    assert response.status_code == 201, response.text
    assert Decimal(response.json()["total_amount"]) == Decimal("19999999998.00")


def test_order_total_too_large_is_rejected(client, db, monkeypatch, user_headers, create_product):
    monkeypatch.setattr(order_service, "MAX_ORDER_TOTAL", Decimal("150.00"))
    product = create_product(price="100.00", stock=10)
    add_to_cart(client, user_headers, product, 2)

    response = checkout(client, user_headers)

    assert response.status_code == 409
    assert response.json()["detail"].startswith("Order total is too large")
    assert stock_of(db, product) == 10
    assert db.scalar(select(OrderItem.id)) is None


def test_cancel_restores_stock_clamped_to_integer_range(
    client, db, user_headers, admin_headers, create_product
):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 5)
    client.patch(
        f"{API}/products/{product.id}", json={"stock": MAX_INT32 - 1}, headers=admin_headers
    )

    response = client.post(f"{ORDERS}/{order['id']}/cancel", headers=user_headers)

    assert response.status_code == 200, response.text
    assert stock_of(db, product) == MAX_INT32
