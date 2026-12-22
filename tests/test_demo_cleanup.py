"""Expired demo shoppers are retired at demo logins: their unpaid orders give back the stock and
the promo-code uses, carts and favorites go, the account is deleted or (with orders) deactivated."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, inspect, select, update

from app.core.config import settings
from app.models import CartItem, Favorite, Order, OrderItem, OrderStatus, Product, PromoCode, User
from app.services import demo as demo_service
from app.services.demo_rules import unusable_password_hash
from tests.conftest import API, demo_login

TTL = timedelta(hours=settings.DEMO_ACCOUNT_TTL_HOURS)


def make_shopper(db, n: int, *, age: timedelta = TTL + timedelta(hours=1), **fields) -> User:
    user = User(
        email=f"demo-shopper-{n:012x}@example.com",
        hashed_password=unusable_password_hash(),
        full_name="Демо-покупатель",
        is_demo=True,
        **fields,
    )
    db.add(user)
    db.commit()
    db.execute(update(User).where(User.id == user.id).values(created_at=datetime.now(UTC) - age))
    db.commit()
    db.refresh(user)
    return user


def make_order(
    db,
    user: User,
    product: Product,
    *,
    quantity: int = 1,
    status: OrderStatus = OrderStatus.PENDING,
    promo_code: str | None = None,
) -> Order:
    """An order as checkout leaves it: the quantity is already taken out of stock."""
    product.stock -= quantity
    total = product.price * quantity
    order = Order(
        user_id=user.id,
        status=status,
        subtotal=total,
        total_amount=total,
        promo_code=promo_code,
        shipping_address="Демо-адрес, 1",
        items=[
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                unit_price=product.price,
                quantity=quantity,
            )
        ],
    )
    db.add(order)
    db.commit()
    return order


def exists(db, user: User) -> bool:
    user_id = inspect(user).identity[0]  # without loading the (maybe deleted) row
    db.expire_all()
    return db.scalar(select(func.count()).select_from(User).where(User.id == user_id)) == 1


def test_expired_shopper_without_orders_is_deleted(db, create_product):
    product = create_product()
    shopper = make_shopper(db, 1)
    db.add_all(
        [
            CartItem(user_id=shopper.id, product_id=product.id, quantity=2),
            Favorite(user_id=shopper.id, product_id=product.id),
        ]
    )
    db.commit()

    assert demo_service.retire_expired_demo_shoppers(db) == 1

    assert not exists(db, shopper)
    assert db.scalar(select(func.count()).select_from(CartItem)) == 0
    assert db.scalar(select(func.count()).select_from(Favorite)) == 0


def test_pending_orders_give_back_stock_and_promo_uses(db, create_product):
    product = create_product(stock=10)
    db.add(PromoCode(code="DEMO10", discount_type="percent", value=Decimal("10"), used_count=1))
    db.commit()
    shopper = make_shopper(db, 1)
    pending = make_order(db, shopper, product, quantity=3, promo_code="DEMO10")
    paid = make_order(db, shopper, product, quantity=2, status=OrderStatus.PAID)
    db.add(Favorite(user_id=shopper.id, product_id=product.id))
    db.commit()
    version = shopper.token_version

    demo_service.retire_expired_demo_shoppers(db)

    db.expire_all()
    assert db.get(Order, pending.id).status == OrderStatus.CANCELLED
    assert db.get(Order, paid.id).status == OrderStatus.PAID  # finished orders stay
    assert db.get(Product, product.id).stock == 8  # 10 - 3 - 2 + 3
    assert db.scalar(select(PromoCode.used_count)) == 0
    # Kept for the sales history, but deactivated and its tokens revoked.
    account = db.get(User, shopper.id)
    assert account.is_active is False
    assert account.token_version == version + 1
    assert db.scalar(select(func.count()).select_from(Favorite)) == 0


def test_fresh_shoppers_real_users_and_the_demo_admin_are_left_alone(
    db, create_user, create_product
):
    fresh = make_shopper(db, 1, age=TTL - timedelta(hours=1))
    real = create_user("old@example.com")
    db.execute(
        update(User)
        .where(User.id == real.id)
        .values(created_at=datetime.now(UTC) - timedelta(days=365))
    )
    demo_admin = make_shopper(db, 2, is_admin=True)
    db.commit()

    assert demo_service.retire_expired_demo_shoppers(db) == 0

    for account in (fresh, real, demo_admin):
        assert exists(db, account)
        assert db.get(User, account.id).is_active is True


def test_cleanup_is_bounded_and_finishes_in_later_runs(db, create_product):
    product = create_product(stock=100)
    shoppers = [make_shopper(db, n) for n in range(5)]
    for shopper in shoppers[:3]:
        make_order(db, shopper, product, status=OrderStatus.DELIVERED)

    assert demo_service.retire_expired_demo_shoppers(db, batch_size=2) == 2
    assert demo_service.retire_expired_demo_shoppers(db, batch_size=2) == 2
    assert demo_service.retire_expired_demo_shoppers(db, batch_size=2) == 1
    # Fully retired accounts (deactivated, only finished orders) never come back.
    assert demo_service.retire_expired_demo_shoppers(db, batch_size=2) == 0

    db.expire_all()
    assert [exists(db, shopper) for shopper in shoppers] == [True, True, True, False, False]
    assert db.scalar(select(func.count()).select_from(User).where(User.is_active.is_(True))) == 0


def test_cleanup_finishes_a_half_done_retirement(db, create_product):
    # E.g. the process stopped right after deactivating the account.
    product = create_product(stock=10)
    shopper = make_shopper(db, 1)
    order = make_order(db, shopper, product, quantity=4)
    db.add(CartItem(user_id=shopper.id, product_id=product.id, quantity=1))
    shopper.is_active = False
    db.commit()

    assert demo_service.retire_expired_demo_shoppers(db) == 1

    db.expire_all()
    assert db.get(Order, order.id).status == OrderStatus.CANCELLED
    assert db.get(Product, product.id).stock == 10
    assert db.scalar(select(func.count()).select_from(CartItem)) == 0


def test_demo_login_retires_expired_shoppers(client, db, demo_login_enabled, create_product):
    product = create_product(stock=5)
    expired = make_shopper(db, 1)
    make_order(db, expired, product, quantity=2)

    demo_login(client)

    db.expire_all()
    assert db.get(Product, product.id).stock == 5
    assert db.get(User, expired.id).is_active is False


def test_token_of_a_retired_shopper_stops_working(client, db, demo_login_enabled):
    headers = demo_login(client)
    db.execute(update(User).values(created_at=datetime.now(UTC) - TTL - timedelta(hours=1)))
    db.commit()

    demo_service.retire_expired_demo_shoppers(db)

    assert client.get(f"{API}/users/me", headers=headers).status_code == 401


def test_a_failing_cleanup_never_breaks_the_login(
    client, db, demo_login_enabled, monkeypatch, caplog
):
    make_shopper(db, 1)

    def broken(*_args, **_kwargs):
        raise RuntimeError("boom")

    monkeypatch.setattr(demo_service, "_retire_demo_shopper", broken)

    headers = demo_login(client)

    assert client.get(f"{API}/users/me", headers=headers).status_code == 200
    assert "Cleaning up demo shopper" in caplog.text


@pytest.mark.parametrize("hours", [1, 48])
def test_ttl_setting_is_used(db, monkeypatch, hours):
    monkeypatch.setattr(settings, "DEMO_ACCOUNT_TTL_HOURS", hours)
    shopper = make_shopper(db, 1, age=timedelta(hours=2))

    demo_service.retire_expired_demo_shoppers(db)

    assert exists(db, shopper) is (hours == 48)


def test_a_demoted_demo_admin_is_never_recreated(client, db, demo_login_enabled):
    """An operator took the demo admin's rights away: the cleanup must not delete the account,
    or the next demo login would create it again as an admin."""
    demo_login(client, "admin")
    db.execute(
        update(User).values(is_admin=False, created_at=datetime.now(UTC) - TTL - timedelta(hours=1))
    )
    db.commit()

    for _ in range(2):
        response = client.post(f"{API}/auth/demo-login", json={"role": "admin"})
        assert response.status_code == 404
    assert db.scalar(select(func.count()).select_from(User).where(User.is_admin.is_(True))) == 0
