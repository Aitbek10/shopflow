from datetime import UTC, datetime
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.models import CartItem, Order, OrderItem, Product
from tests.conftest import API

PRODUCTS = f"{API}/products"


def ids(response) -> list[int]:
    assert response.status_code == 200, response.text
    return [item["id"] for item in response.json()["items"]]


def names(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [item["name"] for item in response.json()["items"]]


# ---------- create ----------


def test_admin_creates_product(client, admin_headers, create_category):
    category = create_category("Laptops", "laptops")
    payload = {
        "name": "UltraBook 14",
        "slug": "ultrabook-14",
        "description": "Light laptop",
        "price": "1299.9",
        "stock": 5,
        "image_url": "https://img.example.com/ultrabook.png",
        "category_id": category.id,
    }

    response = client.post(PRODUCTS, json=payload, headers=admin_headers)

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["name"] == "UltraBook 14"
    assert body["slug"] == "ultrabook-14"
    assert body["price"] == "1299.90"
    assert body["stock"] == 5
    assert body["is_active"] is True
    assert body["image_url"] == "https://img.example.com/ultrabook.png"
    assert body["category_id"] == category.id
    assert body["category"] == {
        "id": category.id,
        "name": "Laptops",
        "name_en": None,
        "slug": "laptops",
    }
    assert body["created_at"]
    assert body["updated_at"]


def test_create_product_defaults(client, admin_headers):
    response = client.post(
        PRODUCTS, json={"name": "Cable", "slug": "cable", "price": 3}, headers=admin_headers
    )

    assert response.status_code == 201
    body = response.json()
    assert body["price"] == "3.00"
    assert body["stock"] == 0
    assert body["is_active"] is True
    assert body["category_id"] is None
    assert body["category"] is None


def test_create_product_duplicate_slug(client, admin_headers, create_product):
    create_product("Cable", "cable")

    response = client.post(
        PRODUCTS, json={"name": "Other", "slug": "cable", "price": "1.00"}, headers=admin_headers
    )

    assert response.status_code == 409
    assert response.json()["detail"] == "Product with this slug already exists"


def test_create_product_unknown_category(client, admin_headers):
    payload = {"name": "Cable", "slug": "cable", "price": "1.00", "category_id": 999}

    response = client.post(PRODUCTS, json=payload, headers=admin_headers)

    assert response.status_code == 400
    assert response.json()["detail"] == "Category not found"


@pytest.mark.parametrize(
    "override",
    [
        {"price": "10.123"},  # more than 2 decimal places
        {"price": "-1.00"},
        {"price": "100000000.00"},  # more than 10 digits
        {"stock": -1},
        {"slug": "Not A Slug"},
        {"name": ""},
        {"price": None},
    ],
)
def test_create_product_validation_errors(client, admin_headers, override):
    payload = {"name": "Cable", "slug": "cable", "price": "1.00", **override}

    response = client.post(PRODUCTS, json=payload, headers=admin_headers)

    assert response.status_code == 422


# ---------- permissions ----------

WRITE_REQUESTS = [
    ("post", PRODUCTS, {"name": "New", "slug": "new", "price": "1.00"}),
    ("patch", f"{PRODUCTS}/1", {"name": "Renamed"}),
    ("delete", f"{PRODUCTS}/1", None),
]


@pytest.mark.parametrize(("method", "url", "payload"), WRITE_REQUESTS)
def test_write_requires_authentication(client, create_product, method, url, payload):
    create_product("Cable", "cable")

    response = client.request(method, url, json=payload)

    assert response.status_code == 401


@pytest.mark.parametrize(("method", "url", "payload"), WRITE_REQUESTS)
def test_write_forbidden_for_regular_user(
    client, user_headers, create_product, method, url, payload
):
    create_product("Cable", "cable")

    response = client.request(method, url, json=payload, headers=user_headers)

    assert response.status_code == 403
    assert names(client.get(PRODUCTS)) == ["Cable"]


# ---------- read one ----------


def test_get_product_by_id_and_slug(client, create_category, create_product):
    category = create_category("Cables", "cables")
    product = create_product("USB Cable", "usb-cable", price="9.50", category=category)

    by_id = client.get(f"{PRODUCTS}/{product.id}")
    by_slug = client.get(f"{PRODUCTS}/slug/usb-cable")

    assert by_id.status_code == 200
    assert by_slug.status_code == 200
    assert by_id.json() == by_slug.json()
    assert by_id.json()["price"] == "9.50"
    assert by_id.json()["category"]["slug"] == "cables"


@pytest.mark.parametrize("url", [f"{PRODUCTS}/999", f"{PRODUCTS}/slug/missing"])
def test_get_missing_product(client, url):
    response = client.get(url)
    assert response.status_code == 404
    assert response.json()["detail"] == "Product not found"


def test_inactive_product_hidden_from_anonymous_and_users(client, user_headers, create_product):
    product = create_product("Hidden", "hidden", is_active=False)

    for headers in ({}, user_headers):
        assert client.get(f"{PRODUCTS}/{product.id}", headers=headers).status_code == 404
        assert client.get(f"{PRODUCTS}/slug/hidden", headers=headers).status_code == 404


def test_inactive_product_visible_to_admin(client, admin_headers, create_product):
    product = create_product("Hidden", "hidden", is_active=False)

    by_id = client.get(f"{PRODUCTS}/{product.id}", headers=admin_headers)
    by_slug = client.get(f"{PRODUCTS}/slug/hidden", headers=admin_headers)

    assert by_id.status_code == 200
    assert by_id.json()["is_active"] is False
    assert by_slug.status_code == 200


# ---------- list: visibility ----------


def test_list_page_shape(client, create_product):
    product = create_product("Cable", "cable")

    response = client.get(PRODUCTS)

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["limit"] == 20
    assert body["offset"] == 0
    assert [item["id"] for item in body["items"]] == [product.id]
    assert body["items"][0]["price"] == "100.00"


def test_list_hides_inactive_and_ignores_include_inactive_for_non_admins(
    client, user_headers, create_product
):
    active = create_product("Active", "active")
    create_product("Inactive", "inactive", is_active=False)

    for headers in ({}, user_headers):
        for params in ({}, {"include_inactive": "true"}):
            response = client.get(PRODUCTS, params=params, headers=headers)
            assert ids(response) == [active.id]
            assert response.json()["total"] == 1


def test_admin_sees_inactive_only_when_requested(client, admin_headers, create_product):
    active = create_product("Active", "active")
    inactive = create_product("Inactive", "inactive", is_active=False)

    default = client.get(PRODUCTS, headers=admin_headers)
    everything = client.get(PRODUCTS, params={"include_inactive": True}, headers=admin_headers)

    assert ids(default) == [active.id]
    assert sorted(ids(everything)) == [active.id, inactive.id]
    assert everything.json()["total"] == 2


# ---------- list: filters ----------


@pytest.fixture
def gadgets(create_product):
    return {
        "mouse": create_product("Wireless Mouse", "mouse", description="Ergonomic grip"),
        "keyboard": create_product("Keyboard", "keyboard", description="Mechanical, wireless"),
        "monitor": create_product("Monitor", "monitor"),
    }


@pytest.mark.parametrize(
    ("q", "expected"),
    [
        ("wireless", {"mouse", "keyboard"}),  # name OR description
        ("ERGO", {"mouse"}),  # case-insensitive, description only
        ("monitor", {"monitor"}),
        ("  monitor  ", {"monitor"}),  # surrounding whitespace is ignored
        ("tablet", set()),
        ("   ", {"mouse", "keyboard", "monitor"}),  # blank query means no filter
    ],
)
def test_filter_by_text_query(client, gadgets, q, expected):
    response = client.get(PRODUCTS, params={"q": q})

    expected_ids = {gadgets[key].id for key in expected}
    assert set(ids(response)) == expected_ids
    assert response.json()["total"] == len(expected_ids)


@pytest.mark.parametrize(
    ("q", "expected"),
    [
        ("0%", "50% off"),
        ("a_b", "a_b cable"),
        ("\\", "back\\slash"),
        ("/%", "1/% rate"),  # the LIKE escape character itself is escaped too
    ],
)
def test_text_query_treats_like_wildcards_literally(client, create_product, q, expected):
    create_product("50% off")
    create_product("500 offers")
    create_product("a_b cable")
    create_product("axb cable")
    create_product("back\\slash")
    create_product("1/% rate")

    assert names(client.get(PRODUCTS, params={"q": q})) == [expected]


def test_filter_by_category_id_and_slug(client, create_category, create_product):
    audio = create_category("Audio", "audio")
    phones = create_category("Phones", "phones")
    headphones = create_product("Headphones", category=audio)
    speaker = create_product("Speaker", category=audio)
    create_product("Phone", category=phones)
    create_product("Uncategorized")

    by_id = client.get(PRODUCTS, params={"category_id": audio.id})
    by_slug = client.get(PRODUCTS, params={"category_slug": "audio"})

    assert sorted(ids(by_id)) == sorted([headphones.id, speaker.id])
    assert sorted(ids(by_slug)) == sorted([headphones.id, speaker.id])
    assert by_slug.json()["total"] == 2
    assert by_slug.json()["items"][0]["category"]["slug"] == "audio"


def test_filter_by_unknown_category_returns_empty_page(client, create_category, create_product):
    create_product("Headphones", category=create_category("Audio", "audio"))

    for params in ({"category_id": 999}, {"category_slug": "nope"}):
        response = client.get(PRODUCTS, params=params)
        assert response.json() == {"items": [], "total": 0, "limit": 20, "offset": 0}


@pytest.fixture
def priced(create_product):
    return {
        price: create_product(f"Item {price}", price=price) for price in ("5.00", "10.00", "20.00")
    }


@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"min_price": "10"}, ["10.00", "20.00"]),  # inclusive lower bound
        ({"max_price": "10.00"}, ["5.00", "10.00"]),  # inclusive upper bound
        ({"min_price": "5.01", "max_price": "19.99"}, ["10.00"]),
        ({"min_price": "10", "max_price": "10"}, ["10.00"]),
        ({"min_price": "0"}, ["5.00", "10.00", "20.00"]),
    ],
)
def test_filter_by_price_range(client, priced, params, expected):
    response = client.get(PRODUCTS, params={**params, "sort": "price_asc"})

    assert ids(response) == [priced[price].id for price in expected]
    assert response.json()["total"] == len(expected)


def test_min_price_greater_than_max_price(client):
    response = client.get(PRODUCTS, params={"min_price": "20", "max_price": "10"})

    assert response.status_code == 400
    assert response.json()["detail"] == "min_price must not be greater than max_price"


@pytest.mark.parametrize(
    "params", [{"min_price": "-1"}, {"max_price": "-0.01"}, {"min_price": "x"}]
)
def test_invalid_price_filter(client, params):
    assert client.get(PRODUCTS, params=params).status_code == 422


def test_filter_by_stock(client, create_product):
    available = create_product("Available", stock=3)
    sold_out = create_product("Sold out", stock=0)

    in_stock = client.get(PRODUCTS, params={"in_stock": "true"})
    out_of_stock = client.get(PRODUCTS, params={"in_stock": "false"})
    unfiltered = client.get(PRODUCTS)

    assert ids(in_stock) == [available.id]
    assert ids(out_of_stock) == [sold_out.id]
    assert sorted(ids(unfiltered)) == sorted([available.id, sold_out.id])


def test_filters_combine(client, create_category, create_product):
    audio = create_category("Audio", "audio")
    match = create_product("Wireless Headphones", price="50.00", stock=2, category=audio)
    create_product("Wireless Earbuds", price="50.00", stock=0, category=audio)  # out of stock
    create_product("Wireless Speaker", price="500.00", stock=2, category=audio)  # too expensive
    create_product("Wireless Phone", price="50.00", stock=2)  # no category
    create_product("Wired Headphones", price="50.00", stock=2, category=audio)  # no text match

    response = client.get(
        PRODUCTS,
        params={
            "q": "wireless",
            "category_slug": "audio",
            "max_price": "100",
            "in_stock": "true",
        },
    )

    assert ids(response) == [match.id]
    assert response.json()["total"] == 1


# ---------- list: sorting ----------


@pytest.mark.parametrize(
    ("sort", "expected"),
    [
        ("price_asc", ["Banana", "cherry", "date", "apple"]),
        ("price_desc", ["apple", "cherry", "date", "Banana"]),  # ties broken by id
        ("name", ["apple", "Banana", "cherry", "date"]),  # case-insensitive
        ("newest", ["date", "cherry", "apple", "Banana"]),
    ],
)
def test_sort_orders(client, create_product, sort, expected):
    create_product("Banana", price="5.00")
    create_product("apple", price="20.00")
    create_product("cherry", price="10.00")
    create_product("date", price="10.00")

    assert names(client.get(PRODUCTS, params={"sort": sort})) == expected


def test_default_sort_is_newest_by_created_at_then_id(client, db, create_product):
    oldest_id_but_newest = create_product("Future")
    first_tie = create_product("Tie A")
    second_tie = create_product("Tie B")
    newest_id_but_oldest = create_product("Past")
    oldest_id_but_newest.created_at = datetime(2099, 1, 1, tzinfo=UTC)
    newest_id_but_oldest.created_at = datetime(2000, 1, 1, tzinfo=UTC)
    first_tie.created_at = second_tie.created_at = datetime(2050, 1, 1, tzinfo=UTC)
    db.commit()

    response = client.get(PRODUCTS)

    assert names(response) == ["Future", "Tie B", "Tie A", "Past"]
    assert names(client.get(PRODUCTS, params={"sort": "newest"})) == names(response)


def test_invalid_sort(client):
    assert client.get(PRODUCTS, params={"sort": "random"}).status_code == 422


# ---------- list: pagination ----------


def test_pagination(client, create_product):
    products = [create_product(f"Item {n}", price=n) for n in range(1, 6)]
    expected_ids = [p.id for p in products]  # price_asc order

    pages = [
        client.get(PRODUCTS, params={"sort": "price_asc", "limit": 2, "offset": offset})
        for offset in (0, 2, 4, 10)
    ]

    assert [ids(page) for page in pages] == [
        expected_ids[0:2],
        expected_ids[2:4],
        expected_ids[4:],
        [],
    ]
    for page, offset in zip(pages, (0, 2, 4, 10), strict=True):
        assert page.json()["total"] == 5
        assert page.json()["limit"] == 2
        assert page.json()["offset"] == offset


def test_total_counts_filtered_rows_not_page(client, create_product):
    for n in range(5):
        create_product(f"Cheap {n}", price="1.00")
    create_product("Expensive", price="999.00")

    response = client.get(PRODUCTS, params={"max_price": "1", "limit": 2})

    assert len(ids(response)) == 2
    assert response.json()["total"] == 5


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"offset": -1}])
def test_invalid_pagination(client, params):
    assert client.get(PRODUCTS, params=params).status_code == 422


# ---------- update ----------


def test_admin_updates_product_partially(client, admin_headers, create_product):
    product = create_product("Cable", "cable", price="10.00", stock=5, description="Old")

    response = client.patch(
        f"{PRODUCTS}/{product.id}",
        json={"price": "12.5", "stock": 0},
        headers=admin_headers,
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["price"] == "12.50"
    assert body["stock"] == 0
    assert body["name"] == "Cable"
    assert body["slug"] == "cable"
    assert body["description"] == "Old"


def test_update_product_category_is_reflected_in_response(
    client, admin_headers, create_category, create_product
):
    audio = create_category("Audio", "audio")
    phones = create_category("Phones", "phones")
    product = create_product("Gadget", "gadget", category=audio)

    moved = client.patch(
        f"{PRODUCTS}/{product.id}", json={"category_id": phones.id}, headers=admin_headers
    )
    cleared = client.patch(
        f"{PRODUCTS}/{product.id}", json={"category_id": None}, headers=admin_headers
    )

    assert moved.status_code == 200
    assert moved.json()["category_id"] == phones.id
    assert moved.json()["category"]["slug"] == "phones"
    assert cleared.status_code == 200
    assert cleared.json()["category_id"] is None
    assert cleared.json()["category"] is None


def test_update_product_unknown_category(client, admin_headers, create_product):
    product = create_product("Cable", "cable")

    response = client.patch(
        f"{PRODUCTS}/{product.id}", json={"category_id": 999}, headers=admin_headers
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Category not found"


def test_update_product_duplicate_slug(client, admin_headers, create_product):
    product = create_product("Cable", "cable")
    create_product("Charger", "charger")

    conflict = client.patch(
        f"{PRODUCTS}/{product.id}", json={"slug": "charger"}, headers=admin_headers
    )
    same_slug = client.patch(
        f"{PRODUCTS}/{product.id}", json={"slug": "cable", "name": "Cable 2"}, headers=admin_headers
    )

    assert conflict.status_code == 409
    assert conflict.json()["detail"] == "Product with this slug already exists"
    assert same_slug.status_code == 200
    assert same_slug.json()["name"] == "Cable 2"


@pytest.mark.parametrize(
    "payload",
    [
        {"name": None},
        {"price": None},
        {"stock": None},
        {"is_active": None},
        {"price": "1.999"},
        {"stock": -5},
        {"slug": "Bad Slug"},
    ],
)
def test_update_product_validation_errors(client, admin_headers, create_product, payload):
    product = create_product("Cable", "cable")
    before = client.get(f"{PRODUCTS}/{product.id}").json()

    response = client.patch(f"{PRODUCTS}/{product.id}", json=payload, headers=admin_headers)

    assert response.status_code == 422
    assert client.get(f"{PRODUCTS}/{product.id}").json() == before


def test_admin_can_deactivate_and_update_inactive_product(client, admin_headers, create_product):
    product = create_product("Cable", "cable")

    deactivated = client.patch(
        f"{PRODUCTS}/{product.id}", json={"is_active": False}, headers=admin_headers
    )
    assert deactivated.status_code == 200
    assert client.get(f"{PRODUCTS}/{product.id}").status_code == 404

    reactivated = client.patch(
        f"{PRODUCTS}/{product.id}", json={"is_active": True}, headers=admin_headers
    )
    assert reactivated.status_code == 200
    assert client.get(f"{PRODUCTS}/{product.id}").status_code == 200


def test_update_product_not_found(client, admin_headers):
    response = client.patch(f"{PRODUCTS}/999", json={"name": "X"}, headers=admin_headers)
    assert response.status_code == 404


# ---------- delete ----------


def test_admin_deletes_product(client, admin_headers, create_product):
    product = create_product("Cable", "cable", is_active=False)

    response = client.delete(f"{PRODUCTS}/{product.id}", headers=admin_headers)

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(f"{PRODUCTS}/{product.id}", headers=admin_headers).status_code == 404


def test_delete_product_removes_cart_items_and_keeps_order_snapshot(
    client, db, admin_headers, user, create_product
):
    product = create_product("Cable", "cable", price="9.99")
    db.add(CartItem(user_id=user.id, product_id=product.id, quantity=2))
    order = Order(
        user_id=user.id,
        total_amount=Decimal("9.99"),
        shipping_address="1 Main St",
        items=[
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                unit_price=product.price,
                quantity=1,
            )
        ],
    )
    db.add(order)
    db.commit()
    order_item_id = order.items[0].id

    response = client.delete(f"{PRODUCTS}/{product.id}", headers=admin_headers)

    assert response.status_code == 204
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Product)) == 0
    assert db.scalar(select(func.count()).select_from(CartItem)) == 0
    order_item = db.get(OrderItem, order_item_id)
    assert order_item is not None
    assert order_item.product_id is None
    assert order_item.product_name == "Cable"
    assert order_item.unit_price == Decimal("9.99")


def test_delete_product_not_found(client, admin_headers):
    response = client.delete(f"{PRODUCTS}/999", headers=admin_headers)
    assert response.status_code == 404
