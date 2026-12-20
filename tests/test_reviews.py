from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.models import Order, OrderItem, OrderStatus, Product, Review
from tests.conftest import API, login

PRODUCTS = f"{API}/products"
REVIEWS = f"{API}/reviews"


def reviews_url(product_id: int) -> str:
    return f"{PRODUCTS}/{product_id}/reviews"


def post_review(client, headers, product_id, rating=5, text=None):
    payload = {"rating": rating} if text is None else {"rating": rating, "text": text}
    return client.post(reviews_url(product_id), json=payload, headers=headers)


def product_rating(db, product_id):
    db.expire_all()
    product = db.get(Product, product_id)
    return product.rating_avg, product.reviews_count


def place_order(db, user, product, status=OrderStatus.PENDING):
    db.add(
        Order(
            user_id=user.id,
            status=status,
            total_amount=product.price,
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
    )
    db.commit()


@pytest.fixture
def other(client, create_user):
    user = create_user("other@example.com", full_name=None)
    return user, login(client, "other@example.com")


# ---------- create ----------


def test_create_review(client, db, user, user_headers, create_product):
    product = create_product()

    response = post_review(client, user_headers, product.id, 4, "  Хороший товар  ")

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["rating"] == 4
    assert body["text"] == "Хороший товар"
    assert body["author_name"] == "Test User"
    assert body["is_own"] is True
    assert body["verified_purchase"] is False
    assert body["product_id"] == product.id
    assert "email" not in str(body) and user.email not in str(body)
    assert product_rating(db, product.id) == (Decimal("4.00"), 1)


def test_create_review_requires_auth(client, create_product):
    product = create_product()
    assert post_review(client, {}, product.id).status_code == 401


def test_blank_text_becomes_null(client, user_headers, create_product):
    product = create_product()
    response = post_review(client, user_headers, product.id, 5, "   ")
    assert response.json()["text"] is None


@pytest.mark.parametrize(
    "payload",
    [
        {"rating": 0},
        {"rating": 6},
        {"rating": "five"},
        {},
        {"rating": 5, "text": "x" * 2001},
        {"rating": 5, "text": "bad\x00text"},
    ],
)
def test_create_review_validation(client, user_headers, create_product, payload):
    product = create_product()
    response = client.post(reviews_url(product.id), json=payload, headers=user_headers)
    assert response.status_code == 422


def test_one_review_per_user_and_product(client, db, user_headers, create_product):
    product = create_product()
    post_review(client, user_headers, product.id, 5)

    response = post_review(client, user_headers, product.id, 1)

    assert response.status_code == 409
    assert response.json()["detail"] == "You have already reviewed this product"
    assert product_rating(db, product.id) == (Decimal("5.00"), 1)


def test_cannot_review_missing_or_inactive_product(client, user_headers, create_product):
    inactive = create_product(is_active=False)
    for product_id in (999, inactive.id):
        response = post_review(client, user_headers, product_id)
        assert response.status_code == 404
        assert response.json()["detail"] == "Product not found"


# ---------- list ----------


def test_list_reviews_with_summary(client, db, user, user_headers, other, create_product):
    other_user, other_headers = other
    product = create_product()
    place_order(db, user, product, OrderStatus.DELIVERED)
    post_review(client, user_headers, product.id, 5, "Отлично")
    post_review(client, other_headers, product.id, 2)

    response = client.get(reviews_url(product.id))

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert body["summary"] == {
        "average": "3.50",
        "count": 2,
        "distribution": {"1": 0, "2": 1, "3": 0, "4": 0, "5": 1},
    }
    assert body["my_review"] is None
    by_rating = {item["rating"]: item for item in body["items"]}
    assert by_rating[5]["verified_purchase"] is True
    assert by_rating[5]["author_name"] == "Test User"
    assert by_rating[2]["verified_purchase"] is False
    assert by_rating[2]["author_name"] == "Покупатель"  # no full_name: never the email
    assert all(item["is_own"] is False for item in body["items"])
    assert "example.com" not in response.text

    mine = client.get(reviews_url(product.id), headers=other_headers).json()
    assert mine["my_review"]["rating"] == 2
    assert [item["is_own"] for item in mine["items"] if item["rating"] == 2] == [True]


def test_cancelled_order_is_not_a_verified_purchase(client, db, user, user_headers, create_product):
    product = create_product()
    place_order(db, user, product, OrderStatus.CANCELLED)
    post_review(client, user_headers, product.id)

    assert client.get(reviews_url(product.id)).json()["items"][0]["verified_purchase"] is False


def test_list_reviews_newest_first_and_paginated(client, db, user, other, create_product):
    _other_user, _ = other
    product = create_product()
    first = Review(product_id=product.id, user_id=user.id, rating=3)
    second = Review(product_id=product.id, user_id=_other_user.id, rating=4)
    db.add_all([first, second])
    db.commit()

    body = client.get(reviews_url(product.id), params={"limit": 1}).json()
    assert body["total"] == 2
    assert [item["id"] for item in body["items"]] == [second.id]
    assert body["limit"] == 1
    page_2 = client.get(reviews_url(product.id), params={"limit": 1, "offset": 1}).json()
    assert [item["id"] for item in page_2["items"]] == [first.id]


def test_empty_summary(client, create_product):
    product = create_product()
    body = client.get(reviews_url(product.id)).json()
    assert body["summary"] == {
        "average": None,
        "count": 0,
        "distribution": {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0},
    }
    assert body["items"] == []


def test_reviews_of_inactive_product_are_hidden(client, admin_headers, create_product):
    product = create_product(is_active=False)
    assert client.get(reviews_url(product.id)).status_code == 404
    assert client.get(reviews_url(product.id), headers=admin_headers).status_code == 200
    assert client.get(reviews_url(999)).status_code == 404


# ---------- update / delete ----------


def test_author_updates_review(client, db, user_headers, create_product):
    product = create_product()
    review_id = post_review(client, user_headers, product.id, 2, "так себе").json()["id"]

    response = client.patch(f"{REVIEWS}/{review_id}", json={"rating": 5}, headers=user_headers)

    assert response.status_code == 200
    assert (response.json()["rating"], response.json()["text"]) == (5, "так себе")
    assert product_rating(db, product.id) == (Decimal("5.00"), 1)

    response = client.patch(f"{REVIEWS}/{review_id}", json={"text": ""}, headers=user_headers)
    assert response.json()["text"] is None


def test_rating_cannot_be_nulled(client, user_headers, create_product):
    product = create_product()
    review_id = post_review(client, user_headers, product.id).json()["id"]
    response = client.patch(f"{REVIEWS}/{review_id}", json={"rating": None}, headers=user_headers)
    assert response.status_code == 422


def test_only_author_updates(client, user_headers, admin_headers, other, create_product):
    _, other_headers = other
    product = create_product()
    review_id = post_review(client, user_headers, product.id).json()["id"]

    for headers in (other_headers, admin_headers):
        response = client.patch(f"{REVIEWS}/{review_id}", json={"rating": 1}, headers=headers)
        assert response.status_code == 403
        assert response.json()["detail"] == "You can only change your own reviews"
    assert client.patch(f"{REVIEWS}/{review_id}", json={"rating": 1}).status_code == 401
    assert (
        client.patch(f"{REVIEWS}/999", json={"rating": 1}, headers=user_headers).status_code == 404
    )


def test_author_deletes_review(client, db, user_headers, other, create_product):
    _, other_headers = other
    product = create_product()
    review_id = post_review(client, user_headers, product.id, 5).json()["id"]
    post_review(client, other_headers, product.id, 1)

    assert client.delete(f"{REVIEWS}/{review_id}", headers=other_headers).status_code == 403
    assert client.delete(f"{REVIEWS}/{review_id}", headers=user_headers).status_code == 204

    assert product_rating(db, product.id) == (Decimal("1.00"), 1)
    assert client.delete(f"{REVIEWS}/{review_id}", headers=user_headers).status_code == 404


def test_admin_deletes_any_review(client, db, user_headers, admin_headers, create_product):
    product = create_product()
    review_id = post_review(client, user_headers, product.id, 4).json()["id"]

    assert client.delete(f"{REVIEWS}/{review_id}", headers=admin_headers).status_code == 204

    assert product_rating(db, product.id) == (None, 0)


def test_rating_average_is_rounded(client, db, create_user, create_product):
    product = create_product()
    for n, rating in enumerate((5, 4, 4)):
        create_user(f"u{n}@example.com")
        post_review(client, login(client, f"u{n}@example.com"), product.id, rating)

    assert product_rating(db, product.id) == (Decimal("4.33"), 3)
    product_json = client.get(f"{PRODUCTS}/{product.id}").json()
    assert (product_json["rating_avg"], product_json["reviews_count"]) == ("4.33", 3)


# ---------- admin moderation list ----------


def test_admin_lists_all_reviews(
    client, db, user, user_headers, other, admin_headers, create_product
):
    _, other_headers = other
    phone, laptop = create_product("Phone", "phone"), create_product("Laptop", "laptop")
    place_order(db, user, phone, OrderStatus.PAID)
    post_review(client, user_headers, phone.id, 5)
    post_review(client, other_headers, phone.id, 1, "плохо")
    post_review(client, user_headers, laptop.id, 1)

    body = client.get(REVIEWS, headers=admin_headers).json()
    assert body["total"] == 3
    item = next(i for i in body["items"] if i["text"] == "плохо")
    assert item["author_email"] == "other@example.com"
    assert (item["product_name"], item["product_slug"], item["product_id"]) == (
        "Phone",
        "phone",
        phone.id,
    )
    assert item["verified_purchase"] is False
    by_author = {(i["author_email"], i["product_id"]): i for i in body["items"]}
    assert by_author[(user.email, phone.id)]["verified_purchase"] is True
    assert by_author[(user.email, laptop.id)]["verified_purchase"] is False

    filtered = client.get(
        REVIEWS, params={"product_id": phone.id, "rating": 1}, headers=admin_headers
    ).json()
    assert filtered["total"] == 1
    assert filtered["items"][0]["text"] == "плохо"
    assert client.get(REVIEWS, params={"rating": 6}, headers=admin_headers).status_code == 422


def test_review_moderation_list_is_admin_only(client, user_headers):
    assert client.get(REVIEWS).status_code == 401
    assert client.get(REVIEWS, headers=user_headers).status_code == 403


def test_reviews_are_deleted_with_the_product(
    client, db, user_headers, admin_headers, create_product
):
    product = create_product()
    post_review(client, user_headers, product.id)

    client.delete(f"{PRODUCTS}/{product.id}", headers=admin_headers)

    assert db.scalar(select(func.count()).select_from(Review)) == 0


# ---------- catalog sort by rating ----------


def test_sort_by_rating(client, db, create_product):
    unrated = create_product("Unrated")
    good = create_product("Good")
    best = create_product("Best")
    popular = create_product("Popular")
    for product, rating, count in ((good, "4.00", 3), (best, "4.90", 2), (popular, "4.00", 10)):
        product.rating_avg = Decimal(rating)
        product.reviews_count = count
    db.commit()

    response = client.get(PRODUCTS, params={"sort": "rating"})

    assert response.status_code == 200
    names = [item["name"] for item in response.json()["items"]]
    assert names == ["Best", "Popular", "Good", "Unrated"]
    assert unrated.id  # NULL rating last
