"""Row-locking races between cart, checkout and admin operations (PostgreSQL only).

SQLite has no row locks, so these tests only run with TEST_DATABASE_URL pointing at PostgreSQL.
Each test makes one transaction wait for a lock held by another one at a precise point, then
checks the outcome: no lost updates (BL-3), no 500 on cart changes during checkout (BL-4a), no
deadlock between checkout and product deletion (BL-4b), consistent order snapshot (BL-6), items
added during checkout stay in the cart (BL-1), and the pending-orders limit cannot be raced
(SEC-5).
"""

import threading
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from decimal import Decimal
from typing import Any

import pytest
from fastapi import HTTPException
from sqlalchemy import Connection, select, text

from app.core.config import settings
from app.models import CartItem, Order, Product, User
from app.schemas.cart import CartItemAdd, CartItemUpdate
from app.schemas.order import OrderCreate
from app.services import cart as cart_service
from app.services import catalog
from app.services import orders as order_service
from tests.conftest import IS_POSTGRES, TestingSessionLocal, engine

pytestmark = pytest.mark.skipif(not IS_POSTGRES, reason="row locking needs PostgreSQL")

TIMEOUT = 10.0
ORDER = OrderCreate(shipping_address="221B Baker Street, London")


class Worker(threading.Thread):
    """Runs ``fn`` in its own thread; keeps the result or the exception."""

    def __init__(self, fn: Callable[[], Any]) -> None:
        super().__init__(daemon=True)
        self.fn = fn
        self.result: Any = None
        self.error: BaseException | None = None
        self.start()

    def run(self) -> None:
        try:
            self.result = self.fn()
        except BaseException as exc:  # noqa: BLE001 - reported by the test
            self.error = exc

    def outcome(self) -> Any:
        self.join(TIMEOUT)
        assert not self.is_alive(), "worker did not finish"
        if self.error is not None:
            raise self.error
        return self.result


def blocked_backends() -> int:
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
        return conn.execute(
            text(
                "SELECT count(*) FROM pg_stat_activity "
                "WHERE datname = current_database() AND wait_event_type = 'Lock'"
            )
        ).scalar_one()


def wait_until(condition: Callable[[], bool], what: str) -> None:
    deadline = time.monotonic() + TIMEOUT
    while not condition():
        assert time.monotonic() < deadline, f"timed out waiting for {what}"
        time.sleep(0.02)


def wait_for_blocked(count: int) -> None:
    wait_until(lambda: blocked_backends() >= count, f"{count} transaction(s) to wait on a lock")


@contextmanager
def lock_holder() -> Iterator[Connection]:
    """A separate transaction whose locks are held until the block ends (then committed)."""
    with engine.connect() as conn:
        yield conn
        conn.commit()


def in_session(fn: Callable[..., Any], *args: Any) -> Callable[[], Any]:
    def run() -> Any:
        with TestingSessionLocal() as session:
            return fn(session, *args)

    return run


def as_user(user_id: int, fn: Callable[..., Any], *args: Any) -> Callable[[], Any]:
    def run(session):
        return fn(session, session.get(User, user_id), *args)

    return in_session(run)


def cart_of(db, user_id: int) -> list[tuple[int, int]]:
    db.expire_all()
    rows = db.execute(
        select(CartItem.product_id, CartItem.quantity)
        .where(CartItem.user_id == user_id)
        .order_by(CartItem.product_id)
    )
    return [tuple(row) for row in rows]


def put_in_cart(db, user: User, *items: tuple[Product, int]) -> None:
    for product, quantity in items:
        db.add(CartItem(user_id=user.id, product_id=product.id, quantity=quantity))
    db.commit()


@pytest.fixture
def pause_checkout(monkeypatch):
    """Make checkout stop right after it has locked the cart (before taking stock)."""
    reached = threading.Event()
    resume = threading.Event()
    original = order_service._reserve_stock

    def paused(session, cart_item):
        reached.set()
        assert resume.wait(TIMEOUT)
        return original(session, cart_item)

    monkeypatch.setattr(order_service, "_reserve_stock", paused)
    yield reached, resume
    resume.set()  # never leave a worker hanging if the test failed


# ---------- BL-3: concurrent "add to cart" ----------


def test_concurrent_adds_of_the_same_product_are_not_lost(db, user, create_product):
    product = create_product(stock=50)
    put_in_cart(db, user, (product, 1))

    with lock_holder() as conn:
        conn.execute(text("SELECT id FROM cart_items FOR UPDATE"))
        workers = [
            Worker(
                as_user(
                    user.id,
                    cart_service.add_item,
                    CartItemAdd(product_id=product.id, quantity=quantity),
                )
            )
            for quantity in (2, 3)
        ]
        wait_for_blocked(2)

    for worker in workers:
        worker.outcome()
    assert cart_of(db, user.id) == [(product.id, 6)]


# ---------- BL-4a: cart changes while checkout holds the row ----------


def test_cart_update_during_checkout_is_404_not_500(db, user, create_product, pause_checkout):
    reached, resume = pause_checkout
    product = create_product(stock=10)
    put_in_cart(db, user, (product, 1))

    checkout = Worker(as_user(user.id, order_service.checkout, ORDER))
    assert reached.wait(TIMEOUT)
    update = Worker(
        as_user(user.id, cart_service.update_item, product.id, CartItemUpdate(quantity=5))
    )
    wait_for_blocked(1)
    resume.set()

    assert checkout.outcome().status == "pending"
    with pytest.raises(HTTPException) as exc_info:
        update.outcome()
    assert exc_info.value.status_code == 404
    assert cart_of(db, user.id) == []


def test_cart_add_during_checkout_starts_a_new_cart(db, user, create_product, pause_checkout):
    reached, resume = pause_checkout
    product = create_product(stock=10)
    put_in_cart(db, user, (product, 1))

    checkout = Worker(as_user(user.id, order_service.checkout, ORDER))
    assert reached.wait(TIMEOUT)
    add = Worker(
        as_user(user.id, cart_service.add_item, CartItemAdd(product_id=product.id, quantity=2))
    )
    wait_for_blocked(1)
    resume.set()

    assert [item.quantity for item in checkout.outcome().items] == [1]
    assert [item.quantity for item in add.outcome().items] == [2]
    assert cart_of(db, user.id) == [(product.id, 2)]


# ---------- BL-4b: checkout vs. product deletion ----------


def test_deleting_a_product_during_checkout_does_not_deadlock(db, user, create_product):
    first, second = create_product(stock=10), create_product(stock=10)
    put_in_cart(db, user, (first, 1), (second, 1))

    with lock_holder() as conn:
        conn.execute(text("SELECT id FROM products WHERE id = :id FOR UPDATE"), {"id": first.id})
        checkout = Worker(as_user(user.id, order_service.checkout, ORDER))
        wait_for_blocked(1)

        def delete_second(session):
            return catalog.delete_product(session, session.get(Product, second.id))

        deletion = Worker(in_session(delete_second))
        wait_until(
            lambda: not deletion.is_alive() or blocked_backends() >= 2,
            "the deletion to finish or to wait",
        )

    deletion.outcome()
    order = checkout.outcome()
    assert [item.product_id for item in order.items] == [first.id]
    second_id = second.id
    db.expire_all()
    assert db.scalar(select(Product.id).where(Product.id == second_id)) is None


def test_checkout_does_not_block_other_customers_carts(
    db, user, create_user, create_product, pause_checkout
):
    reached, resume = pause_checkout
    product = create_product(stock=10)
    put_in_cart(db, user, (product, 1))
    other = create_user("other@example.com")

    checkout = Worker(as_user(user.id, order_service.checkout, ORDER))
    assert reached.wait(TIMEOUT)  # holds the product row lock now
    add = Worker(
        as_user(other.id, cart_service.add_item, CartItemAdd(product_id=product.id, quantity=1))
    )
    add.join(TIMEOUT / 2)
    finished_while_checkout_was_running = not add.is_alive()
    resume.set()

    checkout.outcome()
    add.outcome()
    assert finished_while_checkout_was_running


# ---------- BL-6: order snapshot vs. concurrent product change ----------


def test_order_records_the_price_of_the_stock_it_takes(db, user, create_product):
    product = create_product(price="10.00", stock=10)
    put_in_cart(db, user, (product, 1))

    with lock_holder() as conn:
        conn.execute(
            text("UPDATE products SET price = 999, stock = 5 WHERE id = :id"), {"id": product.id}
        )
        checkout = Worker(as_user(user.id, order_service.checkout, ORDER))
        wait_for_blocked(1)
    # The admin's change is committed: checkout continues on the new row version.

    order = checkout.outcome()
    assert order.items[0].unit_price == Decimal("999.00")
    assert order.total_amount == Decimal("999.00")
    db.expire_all()
    assert db.get(Product, product.id).stock == 4


# ---------- BL-1: item added while checkout waits ----------


def test_item_added_while_checkout_waits_stays_in_cart(db, user, create_product):
    first, second = create_product(stock=10), create_product(stock=10)
    put_in_cart(db, user, (first, 1))

    with lock_holder() as conn:
        conn.execute(text("SELECT id FROM products WHERE id = :id FOR UPDATE"), {"id": first.id})
        checkout = Worker(as_user(user.id, order_service.checkout, ORDER))
        wait_for_blocked(1)
        Worker(
            as_user(user.id, cart_service.add_item, CartItemAdd(product_id=second.id, quantity=3))
        ).outcome()

    order = checkout.outcome()
    assert [item.product_id for item in order.items] == [first.id]
    assert cart_of(db, user.id) == [(second.id, 3)]
    db.expire_all()
    assert db.get(Product, second.id).stock == 10


# ---------- SEC-5: the pending-orders limit cannot be raced ----------


def test_parallel_checkouts_cannot_exceed_the_pending_limit(
    db, monkeypatch, user, create_product, pause_checkout
):
    reached, resume = pause_checkout
    monkeypatch.setattr(settings, "MAX_PENDING_ORDERS_PER_USER", 1)
    first, second = create_product(stock=10), create_product(stock=10)
    put_in_cart(db, user, (first, 1))

    checkout_a = Worker(as_user(user.id, order_service.checkout, ORDER))
    assert reached.wait(TIMEOUT)  # A passed the limit check and holds the user row
    # Another tab adds an item (not blocked) and checks out again.
    Worker(
        as_user(user.id, cart_service.add_item, CartItemAdd(product_id=second.id, quantity=1))
    ).outcome()
    checkout_b = Worker(as_user(user.id, order_service.checkout, ORDER))
    wait_for_blocked(1)
    resume.set()

    checkout_a.outcome()
    with pytest.raises(HTTPException) as exc_info:
        checkout_b.outcome()
    assert exc_info.value.status_code == 409
    db.expire_all()
    assert len(db.scalars(select(Order.id).where(Order.user_id == user.id)).all()) == 1
    assert cart_of(db, user.id) == [(second.id, 1)]
