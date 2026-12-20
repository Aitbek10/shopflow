"""Races around reviews, promo codes, favorites and password resets (PostgreSQL only).

Like test_concurrency_pg: one transaction holds a lock, the others queue up behind it, then the
outcome is checked once everything committed.
"""

from decimal import Decimal

import pytest
from fastapi import HTTPException
from sqlalchemy import select, text

from app.models import Favorite, Order, Product, PromoCode, User
from app.schemas.order import OrderCreate
from app.schemas.review import ReviewCreate
from app.services import favorites as favorite_service
from app.services import orders as order_service
from app.services import password_reset
from app.services import reviews as review_service
from tests.conftest import IS_POSTGRES
from tests.test_concurrency_pg import (
    Worker,
    as_user,
    in_session,
    lock_holder,
    put_in_cart,
    wait_for_blocked,
)

pytestmark = pytest.mark.skipif(not IS_POSTGRES, reason="row locking needs PostgreSQL")


def test_concurrent_reviews_keep_the_rating_consistent(db, create_user, create_product):
    product = create_product()
    users = [create_user(f"u{n}@example.com") for n in range(3)]

    with lock_holder() as conn:
        conn.execute(text("SELECT id FROM products WHERE id = :id FOR UPDATE"), {"id": product.id})
        workers = [
            Worker(
                as_user(
                    user.id,
                    lambda session, u, rating=rating: review_service.create_review(
                        session, u, product.id, ReviewCreate(rating=rating)
                    ),
                )
            )
            for user, rating in zip(users, (5, 4, 3), strict=True)
        ]
        wait_for_blocked(3)

    for worker in workers:
        worker.outcome()
    db.expire_all()
    stored = db.get(Product, product.id)
    assert (stored.reviews_count, stored.rating_avg) == (3, Decimal("4.00"))


def test_parallel_checkouts_cannot_exceed_max_uses(db, create_user, create_product):
    db.add(PromoCode(code="ONCE", discount_type="fixed", value=Decimal("10"), max_uses=1))
    db.commit()
    # Different products: the checkouts do not queue on a product row, both pass validation.
    products = [create_product(stock=10) for _ in range(2)]
    buyers = [create_user(f"b{n}@example.com") for n in range(2)]
    for buyer, product in zip(buyers, products, strict=True):
        put_in_cart(db, buyer, (product, 1))
    order = OrderCreate(shipping_address="221B Baker Street, London", promo_code="ONCE")

    with lock_holder() as conn:
        # Both checkouts validate the code (used_count = 0), then queue on the code's row: the
        # second one's conditional UPDATE then finds used_count = max_uses and matches no row.
        conn.execute(text("SELECT id FROM promo_codes FOR UPDATE"))
        workers = [Worker(as_user(buyer.id, order_service.checkout, order)) for buyer in buyers]
        wait_for_blocked(2)

    outcomes = []
    for worker in workers:
        try:
            outcomes.append(worker.outcome().promo_code)
        except HTTPException as exc:
            outcomes.append((exc.status_code, exc.detail))
    assert sorted(outcomes, key=str) == sorted(
        ["ONCE", (400, "Promo code usage limit reached")], key=str
    )
    db.expire_all()
    assert db.scalar(select(PromoCode.used_count)) == 1
    assert len(db.scalars(select(Order.id)).all()) == 1
    # The failed checkout was rolled back completely (its stock is untouched).
    assert sorted(db.get(Product, product.id).stock for product in products) == [9, 10]


def test_parallel_favorites_cannot_exceed_the_limit(db, monkeypatch, user, create_product):
    monkeypatch.setattr(favorite_service, "MAX_FAVORITES_PER_USER", 1)
    first, second = create_product(), create_product()

    with lock_holder() as conn:
        conn.execute(text("SELECT id FROM users WHERE id = :id FOR UPDATE"), {"id": user.id})
        workers = [
            Worker(as_user(user.id, favorite_service.add_favorite, product.id))
            for product in (first, second)
        ]
        wait_for_blocked(2)

    errors = 0
    for worker in workers:
        try:
            worker.outcome()
        except HTTPException as exc:
            assert exc.status_code == 409
            errors += 1
    assert errors == 1
    db.expire_all()
    assert len(db.scalars(select(Favorite.product_id)).all()) == 1


def test_reset_token_cannot_be_used_twice_concurrently(db, monkeypatch, user):
    sent = []
    monkeypatch.setattr(password_reset, "send_email", sent.append)
    in_session(lambda session: password_reset.request_reset(session, user.email))()
    token = sent[0].body.split("token=")[1].split()[0]

    with lock_holder() as conn:
        conn.execute(text("SELECT id FROM password_reset_tokens FOR UPDATE"))
        workers = [
            Worker(in_session(password_reset.confirm_reset, token, f"new-password-{n}"))
            for n in range(2)
        ]
        wait_for_blocked(2)

    errors = 0
    for worker in workers:
        try:
            worker.outcome()
        except HTTPException as exc:
            assert exc.status_code == 400
            errors += 1
    assert errors == 1
    db.expire_all()
    assert db.get(User, user.id).token_version == 1
