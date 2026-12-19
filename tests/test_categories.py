import pytest

from app.models import Product
from tests.conftest import API

CATEGORIES = f"{API}/categories"


# ---------- public reads ----------


def test_list_categories_is_public_and_ordered_by_name(client, create_category):
    create_category("Laptops", "laptops")
    create_category("Audio", "audio", description="Headphones and speakers")
    create_category("Phones", "phones")

    response = client.get(CATEGORIES)

    assert response.status_code == 200
    body = response.json()
    assert [c["name"] for c in body] == ["Audio", "Laptops", "Phones"]
    assert body[0]["slug"] == "audio"
    assert body[0]["description"] == "Headphones and speakers"
    assert {"id", "created_at"} <= body[0].keys()


def test_list_categories_empty(client):
    response = client.get(CATEGORIES)
    assert response.status_code == 200
    assert response.json() == []


def test_get_category(client, create_category):
    category = create_category("Audio", "audio")

    response = client.get(f"{CATEGORIES}/{category.id}")

    assert response.status_code == 200
    assert response.json()["id"] == category.id
    assert response.json()["slug"] == "audio"


def test_get_category_not_found(client):
    response = client.get(f"{CATEGORIES}/999")
    assert response.status_code == 404
    assert response.json()["detail"] == "Category not found"


# ---------- create ----------


def test_admin_creates_category(client, admin_headers):
    payload = {"name": "Audio", "slug": "audio", "description": "Sound"}

    response = client.post(CATEGORIES, json=payload, headers=admin_headers)

    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Audio"
    assert body["slug"] == "audio"
    assert body["description"] == "Sound"
    assert body["created_at"]
    assert client.get(f"{CATEGORIES}/{body['id']}").status_code == 200


@pytest.mark.parametrize(
    ("payload", "detail"),
    [
        ({"name": "Audio", "slug": "other-slug"}, "Category with this name already exists"),
        ({"name": "Other name", "slug": "audio"}, "Category with this slug already exists"),
    ],
)
def test_create_category_duplicate_conflict(
    client, admin_headers, create_category, payload, detail
):
    create_category("Audio", "audio")

    response = client.post(CATEGORIES, json=payload, headers=admin_headers)

    assert response.status_code == 409
    assert response.json()["detail"] == detail


@pytest.mark.parametrize(
    "slug", ["Audio", "with space", "under_score", "-leading", "trailing-", "double--dash", ""]
)
def test_create_category_invalid_slug(client, admin_headers, slug):
    response = client.post(CATEGORIES, json={"name": "Audio", "slug": slug}, headers=admin_headers)
    assert response.status_code == 422


def test_create_category_empty_name(client, admin_headers):
    response = client.post(CATEGORIES, json={"name": "", "slug": "audio"}, headers=admin_headers)
    assert response.status_code == 422


# ---------- permissions ----------

WRITE_REQUESTS = [
    ("post", CATEGORIES, {"name": "New", "slug": "new"}),
    ("patch", f"{CATEGORIES}/1", {"name": "Renamed"}),
    ("delete", f"{CATEGORIES}/1", None),
]


@pytest.mark.parametrize(("method", "url", "payload"), WRITE_REQUESTS)
def test_write_requires_authentication(client, create_category, method, url, payload):
    create_category("Audio", "audio")

    response = client.request(method, url, json=payload)

    assert response.status_code == 401


@pytest.mark.parametrize(("method", "url", "payload"), WRITE_REQUESTS)
def test_write_forbidden_for_regular_user(
    client, user_headers, create_category, method, url, payload
):
    create_category("Audio", "audio")

    response = client.request(method, url, json=payload, headers=user_headers)

    assert response.status_code == 403
    assert client.get(CATEGORIES).json()[0]["name"] == "Audio"


# ---------- update ----------


def test_admin_updates_category_partially(client, admin_headers, create_category):
    category = create_category("Audio", "audio", description="Old")

    response = client.patch(
        f"{CATEGORIES}/{category.id}", json={"name": "Sound"}, headers=admin_headers
    )

    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Sound"
    assert body["slug"] == "audio"
    assert body["description"] == "Old"


def test_update_category_can_clear_description(client, admin_headers, create_category):
    category = create_category("Audio", "audio", description="Old")

    response = client.patch(
        f"{CATEGORIES}/{category.id}", json={"description": None}, headers=admin_headers
    )

    assert response.status_code == 200
    assert response.json()["description"] is None


def test_update_category_keeping_own_name_and_slug(client, admin_headers, create_category):
    category = create_category("Audio", "audio")

    response = client.patch(
        f"{CATEGORIES}/{category.id}",
        json={"name": "Audio", "slug": "audio", "description": "Same identity"},
        headers=admin_headers,
    )

    assert response.status_code == 200
    assert response.json()["description"] == "Same identity"


@pytest.mark.parametrize(
    ("payload", "detail"),
    [
        ({"name": "Phones"}, "Category with this name already exists"),
        ({"slug": "phones"}, "Category with this slug already exists"),
    ],
)
def test_update_category_duplicate_conflict(
    client, admin_headers, create_category, payload, detail
):
    category = create_category("Audio", "audio")
    create_category("Phones", "phones")

    response = client.patch(f"{CATEGORIES}/{category.id}", json=payload, headers=admin_headers)

    assert response.status_code == 409
    assert response.json()["detail"] == detail


def test_update_category_invalid_slug(client, admin_headers, create_category):
    category = create_category("Audio", "audio")

    response = client.patch(
        f"{CATEGORIES}/{category.id}", json={"slug": "Not A Slug"}, headers=admin_headers
    )

    assert response.status_code == 422


@pytest.mark.parametrize("field", ["name", "slug"])
def test_update_category_rejects_null_for_required_field(
    client, admin_headers, create_category, field
):
    category = create_category("Audio", "audio")
    before = client.get(f"{CATEGORIES}/{category.id}").json()

    response = client.patch(
        f"{CATEGORIES}/{category.id}", json={field: None}, headers=admin_headers
    )

    assert response.status_code == 422
    assert client.get(f"{CATEGORIES}/{category.id}").json() == before


def test_update_category_not_found(client, admin_headers):
    response = client.patch(f"{CATEGORIES}/999", json={"name": "X"}, headers=admin_headers)
    assert response.status_code == 404


# ---------- delete ----------


def test_admin_deletes_category(client, admin_headers, create_category):
    category = create_category("Audio", "audio")

    response = client.delete(f"{CATEGORIES}/{category.id}", headers=admin_headers)

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(f"{CATEGORIES}/{category.id}").status_code == 404


def test_delete_category_keeps_products_uncategorized(
    client, db, admin_headers, create_category, create_product
):
    category = create_category("Audio", "audio")
    other = create_category("Phones", "phones")
    headphones = create_product("Headphones", "headphones", category=category)
    phone = create_product("Phone", "phone", category=other)

    response = client.delete(f"{CATEGORIES}/{category.id}", headers=admin_headers)

    assert response.status_code == 204
    db.expire_all()
    assert db.get(Product, headphones.id).category_id is None
    assert db.get(Product, phone.id).category_id == other.id

    product = client.get(f"{API}/products/{headphones.id}").json()
    assert product["category_id"] is None
    assert product["category"] is None


def test_delete_category_not_found(client, admin_headers):
    response = client.delete(f"{CATEGORIES}/999", headers=admin_headers)
    assert response.status_code == 404
