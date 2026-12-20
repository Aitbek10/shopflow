from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models import DiscountType, Order, PromoCode
from app.services import orders as order_service
from app.services import promo_codes as promo_service
from tests.conftest import API, login

PROMOS = f"{API}/promo-codes"
CART = f"{API}/cart"
CHECK = f"{CART}/promo-code/check"
ORDERS = f"{API}/orders"
ADDRESS = "221B Baker Street, London"


@pytest.fixture
def create_promo(db):
    def _create(code="SALE10", discount_type=DiscountType.PERCENT, value="10", **extra):
        promo = PromoCode(
            code=code, discount_type=discount_type, value=Decimal(str(value)), **extra
        )
        db.add(promo)
        db.commit()
        db.refresh(promo)
        return promo

    return _create


def add_to_cart(client, headers, product, quantity=1):
    response = client.post(
        f"{CART}/items", json={"product_id": product.id, "quantity": quantity}, headers=headers
    )
    assert response.status_code == 200, response.text


def checkout(client, headers, **extra):
    return client.post(ORDERS, json={"shipping_address": ADDRESS, **extra}, headers=headers)


def used_count(db, promo):
    db.expire_all()
    return db.get(PromoCode, promo.id).used_count


# ---------- admin CRUD ----------


def test_admin_creates_promo_code(client, admin_headers):
    response = client.post(
        PROMOS,
        json={
            "code": " spring-25 ",
            "description": "Весенняя демо-скидка",
            "discount_type": "percent",
            "value": "25",
            "min_order_total": "1000",
            "max_uses": 50,
            "valid_from": "2026-03-01T00:00:00+03:00",
            "valid_until": "2026-06-01T00:00:00Z",
        },
        headers=admin_headers,
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["code"] == "SPRING-25"
    assert (body["value"], body["min_order_total"], body["max_uses"]) == ("25.00", "1000.00", 50)
    assert (body["used_count"], body["is_active"]) == (0, True)
    assert body["valid_from"].startswith("2026-02-28T21:00:00")  # stored in UTC


def test_duplicate_code_is_409_case_insensitive(client, admin_headers, create_promo):
    create_promo("SALE10")
    response = client.post(
        PROMOS,
        json={"code": "sale10", "discount_type": "fixed", "value": "100"},
        headers=admin_headers,
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "Promo code already exists"


@pytest.mark.parametrize(
    "payload",
    [
        {"code": "AB", "discount_type": "fixed", "value": "1"},
        {"code": "A" * 33, "discount_type": "fixed", "value": "1"},
        {"code": "BAD CODE", "discount_type": "fixed", "value": "1"},
        {"code": "КОД123", "discount_type": "fixed", "value": "1"},
        {"code": "GOOD", "discount_type": "percent", "value": "0.5"},
        {"code": "GOOD", "discount_type": "percent", "value": "91"},
        {"code": "GOOD", "discount_type": "fixed", "value": "0"},
        {"code": "GOOD", "discount_type": "fixed", "value": "-5"},
        {"code": "GOOD", "discount_type": "bogus", "value": "5"},
        {"code": "GOOD", "discount_type": "fixed", "value": "5", "min_order_total": "-1"},
        {"code": "GOOD", "discount_type": "fixed", "value": "5", "max_uses": 0},
        {"code": "GOOD", "discount_type": "fixed", "value": "5", "valid_from": "2026-01-01T00:00"},
        {
            "code": "GOOD",
            "discount_type": "fixed",
            "value": "5",
            "valid_from": "2026-02-01T00:00:00Z",
            "valid_until": "2026-01-01T00:00:00Z",
        },
    ],
)
def test_create_validation(client, admin_headers, payload):
    assert client.post(PROMOS, json=payload, headers=admin_headers).status_code == 422


def test_promo_admin_endpoints_require_admin(client, user_headers, create_promo):
    promo = create_promo()
    for headers, expected in (({}, 401), (user_headers, 403)):
        assert client.get(PROMOS, headers=headers).status_code == expected
        assert client.get(f"{PROMOS}/{promo.id}", headers=headers).status_code == expected
        assert (
            client.post(
                PROMOS,
                json={"code": "NEW1", "discount_type": "fixed", "value": "1"},
                headers=headers,
            ).status_code
            == expected
        )
        assert (
            client.patch(
                f"{PROMOS}/{promo.id}", json={"is_active": False}, headers=headers
            ).status_code
            == expected
        )
        assert client.delete(f"{PROMOS}/{promo.id}", headers=headers).status_code == expected


def test_list_get_update(client, admin_headers, create_promo):
    promo = create_promo("SALE10")
    create_promo("FLAT100", DiscountType.FIXED, "100")

    listing = client.get(PROMOS, headers=admin_headers).json()
    assert listing["total"] == 2
    assert client.get(f"{PROMOS}/{promo.id}", headers=admin_headers).json()["code"] == "SALE10"
    assert client.get(f"{PROMOS}/999", headers=admin_headers).status_code == 404

    response = client.patch(
        f"{PROMOS}/{promo.id}",
        json={"value": "15", "is_active": False, "code": "RENAMED", "max_uses": None},
        headers=admin_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert (body["value"], body["is_active"], body["code"]) == ("15.00", False, "SALE10")


@pytest.mark.parametrize(
    ("payload", "detail"),
    [
        ({"value": "95"}, "Percent discount must be between 1 and 90"),
        ({"discount_type": None}, "Field(s) cannot be null: discount_type"),
        ({"valid_from": "2027-01-01T00:00:00Z", "valid_until": "2026-01-01T00:00:00Z"}, None),
    ],
)
def test_update_validation(client, admin_headers, create_promo, payload, detail):
    promo = create_promo("SALE10")
    response = client.patch(f"{PROMOS}/{promo.id}", json=payload, headers=admin_headers)
    assert response.status_code == 422
    if detail:
        assert response.json()["detail"] == detail


def test_switching_fixed_to_percent_checks_the_value(client, admin_headers, create_promo):
    promo = create_promo("FLAT500", DiscountType.FIXED, "500")
    response = client.patch(
        f"{PROMOS}/{promo.id}", json={"discount_type": "percent"}, headers=admin_headers
    )
    assert response.status_code == 422


def test_delete_unused_code(client, db, admin_headers, create_promo):
    promo = create_promo()
    assert client.delete(f"{PROMOS}/{promo.id}", headers=admin_headers).status_code == 204
    assert db.scalar(select(PromoCode)) is None


def test_used_code_cannot_be_deleted(
    client, db, admin_headers, user_headers, create_promo, create_product
):
    promo = create_promo()
    add_to_cart(client, user_headers, create_product())
    order_id = checkout(client, user_headers, promo_code="SALE10").json()["id"]
    client.post(f"{ORDERS}/{order_id}/cancel", headers=user_headers)  # gives the use back

    response = client.delete(f"{PROMOS}/{promo.id}", headers=admin_headers)

    assert response.status_code == 409
    assert response.json()["detail"] == (
        "Promo code has already been used: deactivate it instead of deleting"
    )


# ---------- check against the cart ----------


def test_check_percent_code(client, user_headers, create_promo, create_product):
    create_promo("SALE10", value="10", description="Демо")
    add_to_cart(client, user_headers, create_product(price="999.99"), 2)

    response = client.post(CHECK, json={"code": " sale10 "}, headers=user_headers)

    assert response.status_code == 200, response.text
    assert response.json() == {
        "code": "SALE10",
        "description": "Демо",
        "discount_type": "percent",
        "value": "10.00",
        "discount_amount": "200.00",
        "subtotal": "1999.98",
        "total": "1799.98",
    }


def test_fixed_discount_never_exceeds_subtotal(client, user_headers, create_promo, create_product):
    create_promo("BIG", DiscountType.FIXED, "5000")
    add_to_cart(client, user_headers, create_product(price="300"))

    body = client.post(CHECK, json={"code": "BIG"}, headers=user_headers).json()

    assert (body["discount_amount"], body["total"]) == ("300.00", "0.00")


def test_check_requires_auth_and_cart(client, user_headers, create_promo):
    create_promo()
    assert client.post(CHECK, json={"code": "SALE10"}).status_code == 401
    response = client.post(CHECK, json={"code": "SALE10"}, headers=user_headers)
    assert response.status_code == 400
    assert response.json()["detail"] == "Cart is empty"
    assert client.post(CHECK, json={"code": ""}, headers=user_headers).status_code == 422


@pytest.mark.parametrize(
    ("extra", "status", "detail"),
    [
        ({"is_active": False}, 404, "Promo code not found"),
        (
            {"valid_from": datetime.now(UTC) + timedelta(days=1)},
            400,
            "Promo code is not active yet",
        ),
        ({"valid_until": datetime.now(UTC) - timedelta(seconds=1)}, 400, "Promo code has expired"),
        ({"max_uses": 3, "used_count": 3}, 400, "Promo code usage limit reached"),
        (
            {"min_order_total": Decimal("1000")},
            400,
            "Order total is below the minimum for this promo code",
        ),
    ],
)
def test_check_rejections(
    client, user_headers, create_promo, create_product, extra, status, detail
):
    create_promo("SALE10", **extra)
    add_to_cart(client, user_headers, create_product(price="999.99"))

    for response in (
        client.post(CHECK, json={"code": "SALE10"}, headers=user_headers),
        checkout(client, user_headers, promo_code="sale10"),
    ):
        assert response.status_code == status
        assert response.json()["detail"] == detail


def test_unknown_code(client, user_headers, create_product):
    add_to_cart(client, user_headers, create_product())
    response = client.post(CHECK, json={"code": "NOPE"}, headers=user_headers)
    assert response.status_code == 404
    assert response.json()["detail"] == "Promo code not found"


def test_guessing_codes_is_throttled(client, user_headers, create_promo, create_product):
    create_promo("SALE10")
    add_to_cart(client, user_headers, create_product())
    for n in range(promo_service.FREE_FAILED_ATTEMPTS):
        response = client.post(CHECK, json={"code": f"GUESS{n}"}, headers=user_headers)
        assert response.status_code == 404

    blocked = client.post(CHECK, json={"code": "SALE10"}, headers=user_headers)

    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1
    # Checkout with a code is throttled the same way.
    assert checkout(client, user_headers, promo_code="SALE10").status_code == 429


# ---------- checkout ----------


def test_checkout_with_promo_code(client, db, user_headers, create_promo, create_product):
    promo = create_promo("SALE10", value="10")
    add_to_cart(client, user_headers, create_product(price="1000"), 3)

    response = checkout(client, user_headers, promo_code="Sale10")

    assert response.status_code == 201, response.text
    body = response.json()
    assert (body["subtotal"], body["discount_amount"], body["total_amount"]) == (
        "3000.00",
        "300.00",
        "2700.00",
    )
    assert body["promo_code"] == "SALE10"
    assert used_count(db, promo) == 1


def test_checkout_without_code_has_no_discount(client, user_headers, create_product):
    add_to_cart(client, user_headers, create_product(price="10"))

    body = checkout(client, user_headers, promo_code="  ").json()

    assert (body["subtotal"], body["discount_amount"], body["total_amount"]) == (
        "10.00",
        "0.00",
        "10.00",
    )
    assert body["promo_code"] is None


def test_failed_promo_keeps_cart_and_stock(client, db, user_headers, create_product):
    product = create_product(stock=5)
    add_to_cart(client, user_headers, product, 2)

    assert checkout(client, user_headers, promo_code="NOPE").status_code == 404

    assert client.get(CART, headers=user_headers).json()["total_quantity"] == 2
    db.expire_all()
    assert db.get(type(product), product.id).stock == 5
    assert db.scalar(select(Order)) is None


def test_code_can_be_used_once_per_customer(
    client, db, user_headers, create_user, create_promo, create_product
):
    promo = create_promo("SALE10")
    product = create_product(stock=10)
    add_to_cart(client, user_headers, product)
    order_id = checkout(client, user_headers, promo_code="SALE10").json()["id"]

    add_to_cart(client, user_headers, product)
    response = checkout(client, user_headers, promo_code="SALE10")
    assert response.status_code == 400
    assert response.json()["detail"] == "You have already used this promo code"
    assert (
        client.post(CHECK, json={"code": "SALE10"}, headers=user_headers).json()["detail"]
        == "You have already used this promo code"
    )

    # Another customer may use it.
    create_user("other@example.com")
    other = login(client, "other@example.com")
    add_to_cart(client, other, product)
    assert checkout(client, other, promo_code="SALE10").status_code == 201

    # After cancelling the first order the customer may use it again.
    client.post(f"{ORDERS}/{order_id}/cancel", headers=user_headers)
    assert used_count(db, promo) == 1
    assert checkout(client, user_headers, promo_code="SALE10").status_code == 201
    assert used_count(db, promo) == 2


def test_usage_limit(client, db, user_headers, create_user, create_promo, create_product):
    promo = create_promo("ONCE", max_uses=1)
    product = create_product()
    add_to_cart(client, user_headers, product)
    assert checkout(client, user_headers, promo_code="ONCE").status_code == 201

    create_user("other@example.com")
    other = login(client, "other@example.com")
    add_to_cart(client, other, product)
    response = checkout(client, other, promo_code="ONCE")

    assert response.status_code == 400
    assert response.json()["detail"] == "Promo code usage limit reached"
    assert used_count(db, promo) == 1


def test_redeem_is_a_conditional_update(db, user, create_promo):
    """Even if validation passed on a stale row, the UPDATE refuses the use over the limit."""
    promo = create_promo("ONCE", max_uses=1, used_count=1)
    with pytest.raises(Exception) as exc_info:
        promo_service.redeem(db, promo)
    assert exc_info.value.status_code == 400
    db.rollback()
    assert used_count(db, promo) == 1


@pytest.mark.parametrize("canceller", ["user", "admin", "expiry"])
def test_cancelling_gives_the_use_back(
    client, db, user_headers, admin_headers, create_promo, create_product, canceller
):
    promo = create_promo("SALE10", max_uses=1)
    add_to_cart(client, user_headers, create_product())
    order_id = checkout(client, user_headers, promo_code="SALE10").json()["id"]
    assert used_count(db, promo) == 1

    if canceller == "user":
        client.post(f"{ORDERS}/{order_id}/cancel", headers=user_headers)
    elif canceller == "admin":
        client.patch(
            f"{ORDERS}/{order_id}/status", json={"status": "cancelled"}, headers=admin_headers
        )
    else:
        order_service.expire_stale_orders(db, now=datetime.now(UTC) + timedelta(days=30))

    assert used_count(db, promo) == 0


def test_release_never_goes_below_zero(db, create_promo):
    promo = create_promo("SALE10")
    promo_service.release(db, "SALE10")
    db.commit()
    assert used_count(db, promo) == 0


def test_discount_rounding():
    promo = PromoCode(code="X", discount_type=DiscountType.PERCENT, value=Decimal("15"))
    assert promo_service.compute_discount(promo, Decimal("99.99")) == Decimal("15.00")
    promo.value = Decimal("33.33")
    assert promo_service.compute_discount(promo, Decimal("10.00")) == Decimal("3.33")
