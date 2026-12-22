"""Races around the demo shopper cleanup (PostgreSQL only): concurrent demo logins clean up the
same accounts, or the owner checks out while its account is being retired."""

import contextlib
import logging
from decimal import Decimal

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.models import Order, OrderItem, OrderStatus, Product, PromoCode, User
from app.services import demo as demo_service
from app.services import orders as order_service
from tests.conftest import IS_POSTGRES
from tests.test_concurrency_pg import (
    ORDER,
    Worker,
    as_user,
    in_session,
    lock_holder,
    put_in_cart,
    wait_for_blocked,
)
from tests.test_demo_cleanup import make_order, make_shopper

pytestmark = pytest.mark.skipif(not IS_POSTGRES, reason="row locking needs PostgreSQL")


def test_concurrent_cleanups_give_stock_and_promo_uses_back_once(db, create_product, caplog):
    product = create_product(stock=20)
    db.add(PromoCode(code="DEMO10", discount_type="percent", value=Decimal("10"), used_count=3))
    db.commit()
    shoppers = [make_shopper(db, n) for n in range(3)]
    orders = [
        make_order(db, shopper, product, quantity=2, promo_code="DEMO10") for shopper in shoppers
    ]

    with caplog.at_level(logging.INFO, logger="app.services.demo"), lock_holder() as conn:
        # Both cleanups find the same accounts, then queue up behind this lock on their rows.
        conn.execute(text("SELECT id FROM users WHERE is_demo FOR UPDATE"))
        workers = [Worker(in_session(demo_service.retire_expired_demo_shoppers)) for _ in range(2)]
        wait_for_blocked(2)

    assert [worker.outcome() for worker in workers] == [3, 3]
    assert "failed" not in caplog.text
    db.expire_all()
    assert {db.get(Order, order.id).status for order in orders} == {OrderStatus.CANCELLED}
    assert db.get(Product, product.id).stock == 20
    assert db.scalar(select(PromoCode.used_count)) == 0
    assert db.scalar(select(func.count()).select_from(User).where(User.is_active.is_(True))) == 0


def test_checkout_racing_the_cleanup_never_loses_stock(db, create_product, caplog):
    product = create_product(stock=10)
    shopper = make_shopper(db, 1)
    shopper_id, product_id = shopper.id, product.id  # the account may be deleted below
    put_in_cart(db, shopper, (product, 3))

    with caplog.at_level(logging.INFO, logger="app.services.demo"), lock_holder() as conn:
        conn.execute(text("SELECT id FROM users WHERE id = :id FOR UPDATE"), {"id": shopper_id})
        checkout = Worker(as_user(shopper_id, order_service.checkout, ORDER))
        cleanup = Worker(in_session(demo_service.retire_expired_demo_shoppers))
        wait_for_blocked(2)

    assert cleanup.outcome() == 1
    assert "failed" not in caplog.text
    # The checkout may fail: the cart or the account was gone by the time it got the locks.
    with contextlib.suppress(HTTPException, IntegrityError):
        checkout.outcome()

    db.expire_all()
    ordered = db.scalar(
        select(func.coalesce(func.sum(OrderItem.quantity), 0))
        .join(Order)
        .where(Order.status != OrderStatus.CANCELLED)
    )
    # Whatever happened first: every unit is either in stock or in a live order.
    assert db.get(Product, product_id).stock + ordered == 10
    account = db.get(User, shopper_id)
    if account is None:
        assert db.scalar(select(func.count()).select_from(Order)) == 0
    else:
        assert account.is_active is False
