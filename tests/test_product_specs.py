"""Product specifications for the comparison table: validation, create, replace on PATCH."""

import pytest

from app.schemas.product import MAX_SPECS
from tests.conftest import API

PRODUCTS = f"{API}/products"
SPECS = [
    {"name": "Экран", "value": '6,5" AMOLED'},
    {"name": "Вес", "value": "189 г"},
    {"name": "Аккумулятор", "value": "5000 мА·ч"},
]


def create(client, headers, **fields):
    payload = {"name": "Phone", "slug": "phone", "price": "100.00"} | fields
    return client.post(PRODUCTS, json=payload, headers=headers)


def test_specs_are_stored_in_the_given_order(client, admin_headers):
    response = create(client, admin_headers, specs=SPECS)
    assert response.status_code == 201, response.text
    assert response.json()["specs"] == SPECS

    product_id = response.json()["id"]
    assert client.get(f"{PRODUCTS}/{product_id}").json()["specs"] == SPECS
    listed = client.get(PRODUCTS).json()["items"][0]
    assert listed["specs"] == SPECS


def test_specs_default_to_an_empty_list(client, admin_headers, create_product):
    assert create(client, admin_headers).json()["specs"] == []
    product = create_product()
    assert client.get(f"{PRODUCTS}/{product.id}").json()["specs"] == []


def test_names_and_values_are_trimmed(client, admin_headers):
    response = create(client, admin_headers, specs=[{"name": "  Вес ", "value": " 1 кг  "}])
    assert response.json()["specs"] == [{"name": "Вес", "value": "1 кг"}]


@pytest.mark.parametrize(
    "specs",
    [
        [{"name": "", "value": "x"}],
        [{"name": "   ", "value": "x"}],
        [{"name": "x", "value": ""}],
        [{"name": "x" * 61, "value": "x"}],
        [{"name": "x", "value": "x" * 201}],
        [{"name": "x"}],
        [{"name": "Вес", "value": "1"}, {"name": "вес", "value": "2"}],
        [{"name": "Вес", "value": "1"}, {"name": " ВЕС ", "value": "2"}],
        [{"name": f"n{n}", "value": "v"} for n in range(MAX_SPECS + 1)],
        [{"name": "a\x00b", "value": "v"}],
        [{"name": "a", "value": "v", "extra": 1}] * 2,
        "not a list",
        None,
    ],
)
def test_invalid_specs_are_rejected(client, admin_headers, specs):
    assert create(client, admin_headers, specs=specs).status_code == 422


def test_limits_are_inclusive(client, admin_headers):
    specs = [{"name": f"{n:02d}" + "x" * 58, "value": "v" * 200} for n in range(MAX_SPECS)]
    response = create(client, admin_headers, specs=specs)
    assert response.status_code == 201, response.text
    assert len(response.json()["specs"]) == MAX_SPECS


def test_patch_replaces_the_whole_list(client, admin_headers):
    product_id = create(client, admin_headers, specs=SPECS).json()["id"]

    response = client.patch(
        f"{PRODUCTS}/{product_id}",
        json={"specs": [{"name": "Цвет", "value": "Синий"}]},
        headers=admin_headers,
    )
    assert response.status_code == 200
    assert response.json()["specs"] == [{"name": "Цвет", "value": "Синий"}]

    # Other changes leave the specifications alone.
    response = client.patch(f"{PRODUCTS}/{product_id}", json={"stock": 3}, headers=admin_headers)
    assert response.json()["specs"] == [{"name": "Цвет", "value": "Синий"}]

    response = client.patch(f"{PRODUCTS}/{product_id}", json={"specs": []}, headers=admin_headers)
    assert response.json()["specs"] == []


def test_patch_null_is_rejected(client, admin_headers):
    product_id = create(client, admin_headers, specs=SPECS).json()["id"]

    response = client.patch(f"{PRODUCTS}/{product_id}", json={"specs": None}, headers=admin_headers)

    assert response.status_code == 422
    assert client.get(f"{PRODUCTS}/{product_id}").json()["specs"] == SPECS


def test_patch_validates_specs(client, admin_headers):
    product_id = create(client, admin_headers).json()["id"]
    duplicate = [{"name": "A", "value": "1"}, {"name": "a", "value": "2"}]

    response = client.patch(
        f"{PRODUCTS}/{product_id}", json={"specs": duplicate}, headers=admin_headers
    )

    assert response.status_code == 422


def test_only_admins_change_specs(client, user_headers, create_product):
    product = create_product()
    response = client.patch(f"{PRODUCTS}/{product.id}", json={"specs": SPECS}, headers=user_headers)
    assert response.status_code == 403


@pytest.mark.parametrize(
    ("first", "second"),
    [
        ("Вес нетто", "вес  нетто"),
        ("Вес нетто", "Вес\u00a0нетто"),
        ("Дисплей", "Диспле\u0438\u0306"),  # "й" as "и" + combining breve
        ("Straße", "STRASSE"),
    ],
)
def test_names_that_look_the_same_are_duplicates(client, admin_headers, first, second):
    specs = [{"name": first, "value": "1"}, {"name": second, "value": "2"}]
    assert create(client, admin_headers, specs=specs).status_code == 422
