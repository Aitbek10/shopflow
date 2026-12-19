from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.models import CartItem
from tests.conftest import API, login

CART = f"{API}/cart"
ITEMS = f"{CART}/items"


def add_item(client, headers, product_id: int, quantity: int | None = None):
    payload: dict[str, int] = {"product_id": product_id}
    if quantity is not None:
        payload["quantity"] = quantity
    return client.post(ITEMS, json=payload, headers=headers)


def cart_rows(db, user_id: int) -> int:
    return db.scalar(select(func.count()).select_from(CartItem).where(CartItem.user_id == user_id))


# ---------- read ----------


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", CART),
        ("delete", CART),
        ("post", ITEMS),
        ("patch", f"{ITEMS}/1"),
        ("delete", f"{ITEMS}/1"),
    ],
)
def test_cart_requires_auth(client, method, path):
    response = client.request(method, path, json={"product_id": 1, "quantity": 1})
    assert response.status_code == 401


def test_empty_cart(client, user_headers):
    response = client.get(CART, headers=user_headers)

    assert response.status_code == 200
    assert response.json() == {"items": [], "total_quantity": 0, "total_amount": "0.00"}


# ---------- add ----------


def test_add_item_computes_totals(client, user_headers, create_product):
    product = create_product("Mug", "mug", price="19.99", stock=5)

    response = add_item(client, user_headers, product.id, 2)

    assert response.status_code == 200
    body = response.json()
    assert body["total_quantity"] == 2
    assert body["total_amount"] == "39.98"
    [item] = body["items"]
    assert item["product_id"] == product.id
    assert item["quantity"] == 2
    assert item["subtotal"] == "39.98"
    assert item["product"]["name"] == "Mug"
    assert item["product"]["slug"] == "mug"
    assert item["product"]["price"] == "19.99"


def test_add_item_default_quantity_is_one(client, user_headers, create_product):
    product = create_product()

    response = add_item(client, user_headers, product.id)

    assert response.status_code == 200
    assert response.json()["items"][0]["quantity"] == 1


def test_add_same_product_twice_sums_quantities(client, db, user, user_headers, create_product):
    product = create_product(stock=10)

    add_item(client, user_headers, product.id, 2)
    response = add_item(client, user_headers, product.id, 3)

    assert response.status_code == 200
    [item] = response.json()["items"]
    assert item["quantity"] == 5
    assert cart_rows(db, user.id) == 1


def test_cart_with_several_products(client, user_headers, create_product):
    mug = create_product("Mug", price="19.99")
    tea = create_product("Tea", price="5.50")

    add_item(client, user_headers, mug.id, 2)
    response = add_item(client, user_headers, tea.id, 3)

    body = response.json()
    assert [item["product_id"] for item in body["items"]] == [mug.id, tea.id]
    assert [item["subtotal"] for item in body["items"]] == ["39.98", "16.50"]
    assert body["total_quantity"] == 5
    assert body["total_amount"] == "56.48"


def test_add_item_exceeding_stock(client, user_headers, create_product):
    product = create_product(stock=3)

    response = add_item(client, user_headers, product.id, 4)

    assert response.status_code == 400
    assert response.json()["detail"] == "Not enough stock"
    assert client.get(CART, headers=user_headers).json()["items"] == []


def test_add_item_accumulated_quantity_exceeding_stock(client, user_headers, create_product):
    product = create_product(stock=3)
    add_item(client, user_headers, product.id, 2)

    response = add_item(client, user_headers, product.id, 2)

    assert response.status_code == 400
    assert response.json()["detail"] == "Not enough stock"
    assert client.get(CART, headers=user_headers).json()["items"][0]["quantity"] == 2


def test_add_item_accumulated_quantity_exceeding_max(client, user_headers, create_product):
    product = create_product(stock=1000)
    add_item(client, user_headers, product.id, 60)

    response = add_item(client, user_headers, product.id, 41)

    assert response.status_code == 400
    assert "100" in response.json()["detail"]
    assert client.get(CART, headers=user_headers).json()["items"][0]["quantity"] == 60


@pytest.mark.parametrize("quantity", [0, -1, 101])
def test_add_item_invalid_quantity(client, user_headers, create_product, quantity):
    product = create_product(stock=1000)

    response = add_item(client, user_headers, product.id, quantity)

    assert response.status_code == 422


def test_add_inactive_product(client, user_headers, create_product):
    product = create_product(is_active=False)

    response = add_item(client, user_headers, product.id, 1)

    assert response.status_code == 404
    assert response.json()["detail"] == "Product not found"


def test_add_missing_product(client, user_headers):
    response = add_item(client, user_headers, 999, 1)

    assert response.status_code == 404
    assert response.json()["detail"] == "Product not found"


# ---------- update ----------


def test_update_item_quantity(client, user_headers, create_product):
    product = create_product(price="19.99", stock=10)
    add_item(client, user_headers, product.id, 1)

    response = client.patch(f"{ITEMS}/{product.id}", json={"quantity": 4}, headers=user_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["items"][0]["quantity"] == 4
    assert body["total_amount"] == "79.96"


def test_update_item_exceeding_stock(client, user_headers, create_product):
    product = create_product(stock=3)
    add_item(client, user_headers, product.id, 1)

    response = client.patch(f"{ITEMS}/{product.id}", json={"quantity": 4}, headers=user_headers)

    assert response.status_code == 400
    assert response.json()["detail"] == "Not enough stock"
    assert client.get(CART, headers=user_headers).json()["items"][0]["quantity"] == 1


@pytest.mark.parametrize("quantity", [0, 101])
def test_update_item_invalid_quantity(client, user_headers, create_product, quantity):
    product = create_product(stock=1000)
    add_item(client, user_headers, product.id, 1)

    response = client.patch(
        f"{ITEMS}/{product.id}", json={"quantity": quantity}, headers=user_headers
    )

    assert response.status_code == 422


def test_update_item_not_in_cart(client, user_headers, create_product):
    product = create_product()

    response = client.patch(f"{ITEMS}/{product.id}", json={"quantity": 1}, headers=user_headers)

    assert response.status_code == 404


# ---------- delete / clear ----------


def test_remove_item(client, user_headers, create_product):
    mug = create_product(price="19.99")
    tea = create_product(price="5.50")
    add_item(client, user_headers, mug.id, 1)
    add_item(client, user_headers, tea.id, 2)

    response = client.delete(f"{ITEMS}/{mug.id}", headers=user_headers)

    assert response.status_code == 200
    body = response.json()
    assert [item["product_id"] for item in body["items"]] == [tea.id]
    assert body["total_amount"] == "11.00"


def test_remove_item_not_in_cart(client, user_headers, create_product):
    product = create_product()

    response = client.delete(f"{ITEMS}/{product.id}", headers=user_headers)

    assert response.status_code == 404


def test_clear_cart(client, db, user, user_headers, create_product):
    add_item(client, user_headers, create_product().id, 1)
    add_item(client, user_headers, create_product().id, 2)

    response = client.delete(CART, headers=user_headers)

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(CART, headers=user_headers).json()["items"] == []
    assert cart_rows(db, user.id) == 0


def test_clear_empty_cart(client, user_headers):
    assert client.delete(CART, headers=user_headers).status_code == 204


def test_deleted_product_disappears_from_cart(client, db, user_headers, create_product):
    product = create_product()
    add_item(client, user_headers, product.id, 1)

    db.delete(product)
    db.commit()

    assert client.get(CART, headers=user_headers).json()["items"] == []


def test_cart_shows_current_price(client, db, user_headers, create_product):
    product = create_product(price="10.00")
    add_item(client, user_headers, product.id, 2)

    product.price = Decimal("12.50")
    db.commit()

    assert client.get(CART, headers=user_headers).json()["total_amount"] == "25.00"


# ---------- isolation ----------


def test_carts_are_isolated_between_users(
    client, db, user, user_headers, create_user, create_product
):
    product = create_product(stock=10)
    other = create_user("other@example.com")
    other_headers = login(client, other.email)
    add_item(client, user_headers, product.id, 2)

    assert client.get(CART, headers=other_headers).json()["items"] == []
    # The other user cannot touch this user's item, nor does clearing their cart affect it.
    patch = client.patch(f"{ITEMS}/{product.id}", json={"quantity": 5}, headers=other_headers)
    assert patch.status_code == 404
    assert client.delete(f"{ITEMS}/{product.id}", headers=other_headers).status_code == 404
    assert client.delete(CART, headers=other_headers).status_code == 204

    add_item(client, other_headers, product.id, 1)
    assert client.get(CART, headers=user_headers).json()["items"][0]["quantity"] == 2
    assert client.get(CART, headers=other_headers).json()["items"][0]["quantity"] == 1
    assert cart_rows(db, user.id) == 1
    assert cart_rows(db, other.id) == 1
