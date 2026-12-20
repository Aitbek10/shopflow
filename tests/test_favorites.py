from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select

from app.models import Favorite
from app.services import favorites as favorite_service
from tests.conftest import API, login

FAVORITES = f"{API}/favorites"


def add(client, headers, product_id):
    return client.put(f"{FAVORITES}/{product_id}", headers=headers)


def test_favorites_require_auth(client, create_product):
    product = create_product()
    assert client.get(FAVORITES).status_code == 401
    assert client.get(f"{FAVORITES}/ids").status_code == 401
    assert add(client, {}, product.id).status_code == 401
    assert client.delete(f"{FAVORITES}/{product.id}").status_code == 401


def test_add_list_and_remove(client, db, user_headers, create_product):
    first, second = create_product("First"), create_product("Second")

    assert add(client, user_headers, first.id).status_code == 204
    assert add(client, user_headers, second.id).status_code == 204
    # Newest first; created_at may tie within one second, so make the order explicit.
    db.execute(
        Favorite.__table__.update()
        .where(Favorite.product_id == first.id)
        .values(created_at=datetime.now(UTC) - timedelta(hours=1))
    )
    db.commit()

    response = client.get(FAVORITES, headers=user_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert [item["name"] for item in body["items"]] == ["Second", "First"]
    assert {"rating_avg", "reviews_count", "category", "image_url"} <= body["items"][0].keys()
    assert client.get(f"{FAVORITES}/ids", headers=user_headers).json() == [second.id, first.id]

    assert client.delete(f"{FAVORITES}/{first.id}", headers=user_headers).status_code == 204
    assert client.get(f"{FAVORITES}/ids", headers=user_headers).json() == [second.id]


def test_add_and_remove_are_idempotent(client, db, user_headers, create_product):
    product = create_product()

    assert add(client, user_headers, product.id).status_code == 204
    assert add(client, user_headers, product.id).status_code == 204
    assert db.scalar(select(func.count()).select_from(Favorite)) == 1

    assert client.delete(f"{FAVORITES}/{product.id}", headers=user_headers).status_code == 204
    assert client.delete(f"{FAVORITES}/{product.id}", headers=user_headers).status_code == 204
    assert client.delete(f"{FAVORITES}/999", headers=user_headers).status_code == 204


def test_cannot_add_missing_or_inactive_product(client, user_headers, create_product):
    inactive = create_product(is_active=False)

    for product_id in (999, inactive.id):
        response = add(client, user_headers, product_id)
        assert response.status_code == 404
        assert response.json()["detail"] == "Product not found"


def test_inactive_products_are_hidden(client, db, user_headers, create_product):
    product = create_product()
    add(client, user_headers, product.id)
    product.is_active = False
    db.commit()

    body = client.get(FAVORITES, headers=user_headers).json()
    assert (body["total"], body["items"]) == (0, [])
    assert client.get(f"{FAVORITES}/ids", headers=user_headers).json() == []


def test_favorites_are_per_user(client, user_headers, create_user, create_product):
    product = create_product()
    add(client, user_headers, product.id)
    create_user("other@example.com")
    other = login(client, "other@example.com")

    assert client.get(f"{FAVORITES}/ids", headers=other).json() == []
    # Removing it on the other account does not touch the first user's favorites.
    client.delete(f"{FAVORITES}/{product.id}", headers=other)
    assert client.get(f"{FAVORITES}/ids", headers=user_headers).json() == [product.id]


def test_limit(client, db, monkeypatch, user, user_headers, create_product):
    monkeypatch.setattr(favorite_service, "MAX_FAVORITES_PER_USER", 2)
    products = [create_product() for _ in range(3)]
    add(client, user_headers, products[0].id)
    add(client, user_headers, products[1].id)

    response = add(client, user_headers, products[2].id)

    assert response.status_code == 409
    assert response.json()["detail"] == "Favorites limit reached: remove some products first"
    # Re-adding an existing favorite is still fine at the limit.
    assert add(client, user_headers, products[0].id).status_code == 204


def test_pagination(client, user_headers, create_product):
    for _ in range(3):
        add(client, user_headers, create_product().id)

    body = client.get(FAVORITES, params={"limit": 2, "offset": 2}, headers=user_headers).json()
    assert (body["total"], len(body["items"]), body["limit"], body["offset"]) == (3, 1, 2, 2)
    assert client.get(FAVORITES, params={"limit": 101}, headers=user_headers).status_code == 422


def test_deleting_product_removes_favorites(
    client, db, admin_headers, user_headers, create_product
):
    product = create_product()
    add(client, user_headers, product.id)

    client.delete(f"{API}/products/{product.id}", headers=admin_headers)

    assert db.scalar(select(func.count()).select_from(Favorite)) == 0
