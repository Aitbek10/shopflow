"""Similar products (product page) and products by ids (recently viewed, comparison)."""

from decimal import Decimal

import pytest
from sqlalchemy import update

from app.api.routes.products import MAX_IDS, parse_product_ids
from app.models import Product
from tests.conftest import API

PRODUCTS = f"{API}/products"


def rate(db, product: Product, rating: str, count: int = 1) -> None:
    db.execute(
        update(Product)
        .where(Product.id == product.id)
        .values(rating_avg=Decimal(rating), reviews_count=count)
    )
    db.commit()


def similar(client, product_id: int, **params) -> list[int]:
    response = client.get(f"{PRODUCTS}/{product_id}/similar", params=params)
    assert response.status_code == 200, response.text
    return [item["id"] for item in response.json()]


# ---------- similar products ----------


def test_similar_products_ranking(client, db, create_category, create_product):
    phones, laptops = create_category(), create_category()
    target = create_product(price=100, category=phones)
    unrated = create_product(price=110, category=phones)
    best_rated = create_product(price=300, category=phones)
    out_of_stock = create_product(price=100, stock=0, category=phones)
    create_product(price=100, category=phones, is_active=False)
    near_price = create_product(price=101, category=laptops)
    far_price = create_product(price=1000, category=laptops)
    rate(db, best_rated, "4.50")

    ids = similar(client, target.id, limit=12)

    # Same category first (in stock, best rated, then the rest), padded with other products.
    assert ids == [best_rated.id, unrated.id, out_of_stock.id, near_price.id, far_price.id]


def test_closest_price_breaks_ties(client, create_category, create_product):
    category = create_category()
    target = create_product(price=100, category=category)
    far = create_product(price=150, category=category)
    near = create_product(price=90, category=category)

    assert similar(client, target.id) == [near.id, far.id]


def test_default_limit_and_bounds(client, create_category, create_product):
    category = create_category()
    target = create_product(category=category)
    for _ in range(14):
        create_product(category=category)

    assert len(similar(client, target.id)) == 4
    assert len(similar(client, target.id, limit=12)) == 12
    for bad in (0, 13, -1):
        response = client.get(f"{PRODUCTS}/{target.id}/similar", params={"limit": bad})
        assert response.status_code == 422


def test_product_without_category_gets_other_products(client, create_product):
    target = create_product(price=100)
    other = create_product(price=120)

    assert similar(client, target.id) == [other.id]


def test_only_the_product_itself_means_no_similar_products(client, create_product):
    target = create_product()
    assert similar(client, target.id) == []


def test_similar_of_missing_or_inactive_product_is_404(client, create_product, admin_headers):
    hidden = create_product(is_active=False)
    visible = create_product()

    for product_id in (hidden.id, 999_999):
        response = client.get(f"{PRODUCTS}/{product_id}/similar")
        assert response.status_code == 404
        assert response.json() == {"detail": "Product not found"}
    # Admins may open inactive products (like GET /products/{id}); the list stays active-only.
    response = client.get(f"{PRODUCTS}/{hidden.id}/similar", headers=admin_headers)
    assert [item["id"] for item in response.json()] == [visible.id]


def test_similar_products_have_the_full_product_shape(client, create_category, create_product):
    category = create_category()
    target = create_product(category=category)
    create_product(category=category)

    item = client.get(f"{PRODUCTS}/{target.id}/similar").json()[0]
    assert {"id", "name", "slug", "price", "category", "specs", "rating_avg"} <= item.keys()


# ---------- products by ids ----------


def by_ids(client, ids: str, headers=None) -> list[int]:
    response = client.get(f"{PRODUCTS}/by-ids", params={"ids": ids}, headers=headers)
    assert response.status_code == 200, response.text
    return [item["id"] for item in response.json()]


def test_products_come_in_the_requested_order(client, create_product):
    a, b, c = create_product(), create_product(), create_product()

    assert by_ids(client, f"{c.id},{a.id},{b.id}") == [c.id, a.id, b.id]
    assert by_ids(client, f" {b.id} , {a.id} ") == [b.id, a.id]


def test_unknown_inactive_and_duplicate_ids(client, create_product, admin_headers):
    a = create_product()
    hidden = create_product(is_active=False)
    ids = f"{a.id},999999,{hidden.id},{a.id}"

    assert by_ids(client, ids) == [a.id]
    assert by_ids(client, ids, headers=admin_headers) == [a.id, hidden.id]


def test_at_most_24_ids(client, create_product):
    product = create_product()
    assert by_ids(client, ",".join([str(product.id)] * MAX_IDS)) == [product.id]

    response = client.get(f"{PRODUCTS}/by-ids", params={"ids": ",".join(["1"] * (MAX_IDS + 1))})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["query", "ids"]


@pytest.mark.parametrize(
    "ids", ["", " , ", "a", "1,b", "0", "-1", "1.5", "2147483648", "١", "1;2", "1 2"]
)
def test_invalid_ids_are_rejected(client, ids):
    response = client.get(f"{PRODUCTS}/by-ids", params={"ids": ids})
    assert response.status_code == 422


def test_ids_parameter_is_required(client):
    assert client.get(f"{PRODUCTS}/by-ids").status_code == 422


def test_parse_product_ids():
    assert parse_product_ids("3,1,7,3") == [3, 1, 7]
    assert parse_product_ids("5,") == [5]
    with pytest.raises(ValueError):
        parse_product_ids("1,,x")
