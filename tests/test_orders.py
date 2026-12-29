from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.models import CartItem, Order, Product
from tests.conftest import API, login

CART = f"{API}/cart"
ORDERS = f"{API}/orders"
ADDRESS = "221B Baker Street, London"


# ---------- helpers ----------


def add_to_cart(client, headers, product, quantity: int = 1) -> None:
    response = client.post(
        f"{CART}/items", json={"product_id": product.id, "quantity": quantity}, headers=headers
    )
    assert response.status_code == 200, response.text


def checkout(client, headers, **extra):
    return client.post(ORDERS, json={"shipping_address": ADDRESS, **extra}, headers=headers)


def place_order(client, headers, product, quantity: int = 1) -> dict:
    add_to_cart(client, headers, product, quantity)
    response = checkout(client, headers)
    assert response.status_code == 201, response.text
    return response.json()


def set_status(client, admin_headers, order_id: int, status: str):
    return client.patch(
        f"{ORDERS}/{order_id}/status", json={"status": status}, headers=admin_headers
    )


def stock_of(db, product) -> int:
    return db.scalar(select(Product.stock).where(Product.id == product.id))


def count(db, model, *where) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*where))


@pytest.fixture
def other_headers(client, create_user) -> dict[str, str]:
    create_user("other@example.com")
    return login(client, "other@example.com")


# ---------- checkout ----------


def test_checkout_success(client, db, user, user_headers, create_product):
    mug = create_product("Mug", price="19.99", stock=10)
    tea = create_product("Tea", price="5.50", stock=5)
    add_to_cart(client, user_headers, mug, 2)
    add_to_cart(client, user_headers, tea, 3)

    response = checkout(client, user_headers, contact_phone="+1 555 0100", comment="Ring twice")

    assert response.status_code == 201
    body = response.json()
    assert body["user_id"] == user.id
    assert body["status"] == "pending"
    assert body["total_amount"] == "56.48"
    assert body["shipping_address"] == ADDRESS
    assert body["contact_phone"] == "+1 555 0100"
    assert body["comment"] == "Ring twice"
    assert "created_at" in body and "updated_at" in body
    items = {item["product_id"]: item for item in body["items"]}
    assert items == {
        mug.id: {
            "product_id": mug.id,
            "product_name": "Mug",
            "product_name_en": None,
            "unit_price": "19.99",
            "quantity": 2,
            "subtotal": "39.98",
        },
        tea.id: {
            "product_id": tea.id,
            "product_name": "Tea",
            "product_name_en": None,
            "unit_price": "5.50",
            "quantity": 3,
            "subtotal": "16.50",
        },
    }

    assert stock_of(db, mug) == 8
    assert stock_of(db, tea) == 2
    assert client.get(CART, headers=user_headers).json()["items"] == []
    assert count(db, CartItem, CartItem.user_id == user.id) == 0


def test_checkout_can_take_all_remaining_stock(client, db, user_headers, create_product):
    product = create_product(stock=2)

    place_order(client, user_headers, product, 2)

    assert stock_of(db, product) == 0


def test_checkout_requires_auth(client):
    assert client.post(ORDERS, json={"shipping_address": ADDRESS}).status_code == 401


def test_checkout_empty_cart(client, db, user_headers):
    response = checkout(client, user_headers)

    assert response.status_code == 400
    assert response.json()["detail"] == "Cart is empty"
    assert count(db, Order) == 0


def test_checkout_invalid_payload(client, user_headers, create_product):
    add_to_cart(client, user_headers, create_product())

    response = client.post(ORDERS, json={"shipping_address": "x"}, headers=user_headers)

    assert response.status_code == 422


def test_checkout_insufficient_stock_changes_nothing(
    client, db, user, user_headers, create_product
):
    # The first product (lower id) is reserved before the second one fails,
    # so this also proves the partial stock decrement is rolled back.
    mug = create_product("Mug", stock=10)
    tea = create_product("Rare Tea", stock=5)
    add_to_cart(client, user_headers, mug, 2)
    add_to_cart(client, user_headers, tea, 3)
    tea.stock = 1  # someone else bought it in the meantime
    db.commit()

    response = checkout(client, user_headers)

    assert response.status_code == 409
    assert "Rare Tea" in response.json()["detail"]
    assert stock_of(db, mug) == 10
    assert stock_of(db, tea) == 1
    assert count(db, Order) == 0
    cart = client.get(CART, headers=user_headers).json()
    assert [(item["product_id"], item["quantity"]) for item in cart["items"]] == [
        (mug.id, 2),
        (tea.id, 3),
    ]


def test_checkout_inactive_product_changes_nothing(client, db, user_headers, create_product):
    mug = create_product("Mug", stock=10)
    lamp = create_product("Old Lamp", stock=10)
    add_to_cart(client, user_headers, mug, 1)
    add_to_cart(client, user_headers, lamp, 1)
    lamp.is_active = False
    db.commit()

    response = checkout(client, user_headers)

    assert response.status_code == 409
    assert "Old Lamp" in response.json()["detail"]
    assert stock_of(db, mug) == 10
    assert stock_of(db, lamp) == 10
    assert count(db, Order) == 0
    assert len(client.get(CART, headers=user_headers).json()["items"]) == 2


def test_price_change_after_order_does_not_affect_it(client, db, user_headers, create_product):
    product = create_product("Mug", price="19.99", stock=10)
    order = place_order(client, user_headers, product, 2)

    product.price = Decimal("99.00")
    product.name = "Renamed Mug"
    db.commit()

    body = client.get(f"{ORDERS}/{order['id']}", headers=user_headers).json()
    assert body["total_amount"] == "39.98"
    [item] = body["items"]
    assert item["unit_price"] == "19.99"
    assert item["product_name"] == "Mug"


def test_product_deletion_keeps_order_item_snapshot(client, db, user_headers, create_product):
    product = create_product("Mug", price="19.99", stock=10)
    order = place_order(client, user_headers, product, 2)

    db.delete(product)
    db.commit()

    body = client.get(f"{ORDERS}/{order['id']}", headers=user_headers).json()
    assert body["total_amount"] == "39.98"
    assert body["items"] == [
        {
            "product_id": None,
            "product_name": "Mug",
            "product_name_en": None,
            "unit_price": "19.99",
            "quantity": 2,
            "subtotal": "39.98",
        }
    ]


# ---------- listing / reading ----------


def test_list_own_orders_only_newest_first(
    client, user, user_headers, other_headers, create_product
):
    product = create_product(stock=100)
    first = place_order(client, user_headers, product)
    place_order(client, other_headers, product)
    second = place_order(client, user_headers, product)

    response = client.get(ORDERS, headers=user_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert [order["id"] for order in body["items"]] == [second["id"], first["id"]]
    assert all(order["user_id"] == user.id for order in body["items"])


def test_list_orders_pagination(client, user_headers, create_product):
    product = create_product(stock=100)
    ids = [place_order(client, user_headers, product)["id"] for _ in range(3)]

    page1 = client.get(ORDERS, params={"limit": 2}, headers=user_headers).json()
    page2 = client.get(ORDERS, params={"limit": 2, "offset": 2}, headers=user_headers).json()

    assert (page1["total"], page1["limit"], page1["offset"]) == (3, 2, 0)
    assert [order["id"] for order in page1["items"]] == [ids[2], ids[1]]
    assert (page2["total"], page2["limit"], page2["offset"]) == (3, 2, 2)
    assert [order["id"] for order in page2["items"]] == [ids[0]]


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"offset": -1}])
def test_list_orders_invalid_pagination(client, user_headers, params):
    assert client.get(ORDERS, params=params, headers=user_headers).status_code == 422


def test_list_orders_status_filter(client, user_headers, create_product):
    product = create_product(stock=100)
    kept = place_order(client, user_headers, product)
    cancelled = place_order(client, user_headers, product)
    client.post(f"{ORDERS}/{cancelled['id']}/cancel", headers=user_headers)

    pending = client.get(ORDERS, params={"status": "pending"}, headers=user_headers).json()
    gone = client.get(ORDERS, params={"status": "cancelled"}, headers=user_headers).json()

    assert [order["id"] for order in pending["items"]] == [kept["id"]]
    assert pending["total"] == 1
    assert [order["id"] for order in gone["items"]] == [cancelled["id"]]
    assert gone["total"] == 1
    assert client.get(ORDERS, params={"status": "bogus"}, headers=user_headers).status_code == 422


def test_get_own_order(client, user_headers, create_product):
    order = place_order(client, user_headers, create_product())

    response = client.get(f"{ORDERS}/{order['id']}", headers=user_headers)

    assert response.status_code == 200
    assert response.json() == order


def test_get_other_users_order_is_404(client, user_headers, other_headers, create_product):
    order = place_order(client, user_headers, create_product())

    response = client.get(f"{ORDERS}/{order['id']}", headers=other_headers)

    assert response.status_code == 404
    assert response.json()["detail"] == "Order not found"


def test_get_missing_order(client, user_headers):
    assert client.get(f"{ORDERS}/999", headers=user_headers).status_code == 404


def test_admin_can_view_any_order(client, user_headers, admin_headers, create_product):
    order = place_order(client, user_headers, create_product())

    response = client.get(f"{ORDERS}/{order['id']}", headers=admin_headers)

    assert response.status_code == 200
    assert response.json()["id"] == order["id"]


def test_admin_lists_all_orders_with_filters(
    client, user, user_headers, other_headers, admin_headers, create_product
):
    product = create_product(stock=100)
    mine = place_order(client, user_headers, product)
    theirs = place_order(client, other_headers, product)
    paid = place_order(client, user_headers, product)
    assert set_status(client, admin_headers, paid["id"], "paid").status_code == 200

    everything = client.get(f"{ORDERS}/all", headers=admin_headers).json()
    by_user = client.get(f"{ORDERS}/all", params={"user_id": user.id}, headers=admin_headers).json()
    by_status = client.get(
        f"{ORDERS}/all", params={"status": "pending"}, headers=admin_headers
    ).json()
    combined = client.get(
        f"{ORDERS}/all", params={"status": "pending", "user_id": user.id}, headers=admin_headers
    ).json()
    paged = client.get(
        f"{ORDERS}/all", params={"limit": 1, "offset": 1}, headers=admin_headers
    ).json()

    assert everything["total"] == 3
    assert [o["id"] for o in everything["items"]] == [paid["id"], theirs["id"], mine["id"]]
    assert [o["id"] for o in by_user["items"]] == [paid["id"], mine["id"]]
    assert [o["id"] for o in by_status["items"]] == [theirs["id"], mine["id"]]
    assert [o["id"] for o in combined["items"]] == [mine["id"]]
    assert paged["total"] == 3
    assert [o["id"] for o in paged["items"]] == [theirs["id"]]


def test_non_admin_cannot_list_all_orders(client, user_headers):
    assert client.get(f"{ORDERS}/all", headers=user_headers).status_code == 403


# ---------- cancellation ----------


def test_cancel_pending_order_restores_stock(client, db, user_headers, create_product):
    mug = create_product(stock=10)
    tea = create_product(stock=5)
    add_to_cart(client, user_headers, mug, 2)
    add_to_cart(client, user_headers, tea, 5)
    order = checkout(client, user_headers).json()
    assert (stock_of(db, mug), stock_of(db, tea)) == (8, 0)

    response = client.post(f"{ORDERS}/{order['id']}/cancel", headers=user_headers)

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert (stock_of(db, mug), stock_of(db, tea)) == (10, 5)


def test_cancel_twice_does_not_restore_stock_twice(client, db, user_headers, create_product):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 3)
    client.post(f"{ORDERS}/{order['id']}/cancel", headers=user_headers)

    response = client.post(f"{ORDERS}/{order['id']}/cancel", headers=user_headers)

    assert response.status_code == 409
    assert stock_of(db, product) == 10


@pytest.mark.parametrize("status", ["paid", "cancelled"])
def test_cancel_non_pending_order(client, db, user_headers, admin_headers, create_product, status):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 3)
    set_status(client, admin_headers, order["id"], status)
    expected_stock = stock_of(db, product)

    response = client.post(f"{ORDERS}/{order['id']}/cancel", headers=user_headers)

    assert response.status_code == 409
    assert stock_of(db, product) == expected_stock


def test_cancel_order_with_deleted_product(client, db, user_headers, create_product):
    mug = create_product(stock=10)
    gone = create_product(stock=10)
    add_to_cart(client, user_headers, mug, 2)
    add_to_cart(client, user_headers, gone, 2)
    order = checkout(client, user_headers).json()
    db.delete(gone)
    db.commit()

    response = client.post(f"{ORDERS}/{order['id']}/cancel", headers=user_headers)

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert stock_of(db, mug) == 10


def test_cannot_cancel_other_users_order(client, db, user_headers, other_headers, create_product):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 1)

    response = client.post(f"{ORDERS}/{order['id']}/cancel", headers=other_headers)

    assert response.status_code == 404
    assert stock_of(db, product) == 9


def test_admin_can_cancel_any_pending_order(
    client, db, user_headers, admin_headers, create_product
):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 4)

    response = client.post(f"{ORDERS}/{order['id']}/cancel", headers=admin_headers)

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert stock_of(db, product) == 10


# ---------- admin status workflow ----------


def test_admin_status_happy_path(client, db, user_headers, admin_headers, create_product):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 2)

    for status in ("paid", "shipped", "delivered"):
        response = set_status(client, admin_headers, order["id"], status)
        assert response.status_code == 200, response.text
        assert response.json()["status"] == status

    assert client.get(f"{ORDERS}/{order['id']}", headers=user_headers).json()["status"] == (
        "delivered"
    )
    assert stock_of(db, product) == 8


@pytest.mark.parametrize(
    ("path", "target"),
    [
        pytest.param([], "shipped", id="pending->shipped"),
        pytest.param([], "delivered", id="pending->delivered"),
        pytest.param([], "pending", id="pending->pending"),
        pytest.param(["paid"], "pending", id="paid->pending"),
        pytest.param(["paid", "shipped"], "cancelled", id="shipped->cancelled"),
        pytest.param(["paid", "shipped", "delivered"], "pending", id="delivered->pending"),
        pytest.param(["cancelled"], "paid", id="cancelled->paid"),
    ],
)
def test_admin_invalid_status_transition(
    client, db, user_headers, admin_headers, create_product, path, target
):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 2)
    for status in path:
        assert set_status(client, admin_headers, order["id"], status).status_code == 200
    current = path[-1] if path else "pending"
    expected_stock = stock_of(db, product)

    response = set_status(client, admin_headers, order["id"], target)

    assert response.status_code == 409
    assert response.json()["detail"] == f"Cannot change status from {current} to {target}"
    assert client.get(f"{ORDERS}/{order['id']}", headers=admin_headers).json()["status"] == current
    assert stock_of(db, product) == expected_stock


def test_admin_cancel_paid_order_restores_stock(
    client, db, user_headers, admin_headers, create_product
):
    product = create_product(stock=10)
    order = place_order(client, user_headers, product, 4)
    set_status(client, admin_headers, order["id"], "paid")
    assert stock_of(db, product) == 6

    response = set_status(client, admin_headers, order["id"], "cancelled")

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert stock_of(db, product) == 10


def test_non_admin_cannot_change_status(client, user_headers, create_product):
    order = place_order(client, user_headers, create_product())

    assert set_status(client, user_headers, order["id"], "paid").status_code == 403


def test_change_status_of_missing_order(client, admin_headers):
    assert set_status(client, admin_headers, 999, "paid").status_code == 404


def test_change_status_invalid_value(client, user_headers, admin_headers, create_product):
    order = place_order(client, user_headers, create_product())

    assert set_status(client, admin_headers, order["id"], "lost").status_code == 422
