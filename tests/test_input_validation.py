"""Inputs PostgreSQL cannot store or compare are rejected with 422, never 500 (SEC-6, BL-5);
JSON responses declare their charset (DOC-2); FK columns used by cascades are indexed (BL-7)."""

import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import DataError

from app.db.session import engine as app_engine
from app.services import catalog
from tests.conftest import API, engine

BIG = 2**31  # one more than the largest INTEGER
NUL = "a\x00b"


@pytest.fixture
def product(create_product):
    return create_product(stock=10)


@pytest.mark.parametrize(
    ("method", "path", "kwargs"),
    [
        ("get", f"/products/{BIG}", {}),
        ("get", "/products", {"params": {"category_id": BIG}}),
        ("get", "/products", {"params": {"category_id": 10**30}}),
        ("get", "/products", {"params": {"offset": 10**19}}),
        ("get", "/products", {"params": {"offset": 100_001}}),
        ("get", "/products", {"params": {"q": NUL}}),
        ("get", "/products", {"params": {"category_slug": NUL}}),
        ("get", "/products", {"params": {"min_price": "1e1000000"}}),
        ("get", "/products", {"params": {"max_price": "1e-1000000"}}),
        ("get", "/products/slug/a%00b", {}),
        ("get", f"/categories/{BIG}", {}),
        (
            "post",
            "/auth/register",
            {"json": {"email": "a@example.com", "password": "x" * 8, "full_name": NUL}},
        ),
        ("post", "/auth/register", {"json": {"email": "a@example.com", "password": "pass\x00wd1"}}),
    ],
)
def test_public_endpoints_reject_unstorable_values(client, method, path, kwargs):
    response = client.request(method.upper(), f"{API}{path}", **kwargs)

    assert response.status_code == 422, response.text


@pytest.mark.parametrize(
    ("method", "path", "kwargs"),
    [
        ("patch", "/users/me", {"json": {"full_name": NUL}}),
        ("get", f"/orders/{BIG}", {}),
        ("post", f"/orders/{BIG}/cancel", {}),
        ("post", "/cart/items", {"json": {"product_id": BIG}}),
        ("patch", f"/cart/items/{BIG}", {"json": {"quantity": 1}}),
        ("delete", f"/cart/items/{BIG}", {}),
        ("post", "/orders", {"json": {"shipping_address": f"Street {NUL}"}}),
        ("post", "/orders", {"json": {"shipping_address": "Main street 1", "comment": NUL}}),
    ],
)
def test_user_endpoints_reject_unstorable_values(client, user_headers, method, path, kwargs):
    response = client.request(method.upper(), f"{API}{path}", headers=user_headers, **kwargs)

    assert response.status_code == 422, response.text


@pytest.mark.parametrize(
    ("method", "path", "kwargs"),
    [
        ("get", "/orders/all", {"params": {"user_id": BIG}}),
        ("get", f"/users/{BIG}", {}),
        ("patch", f"/users/{BIG}", {"json": {"full_name": "x"}}),
        ("patch", f"/orders/{BIG}/status", {"json": {"status": "paid"}}),
        ("post", "/products", {"json": {"name": "P", "slug": "p", "price": "1.00", "stock": BIG}}),
        ("post", "/products", {"json": {"name": NUL, "slug": "p", "price": "1.00"}}),
        (
            "post",
            "/products",
            {"json": {"name": "P", "slug": "p", "price": "1", "category_id": BIG}},
        ),
        ("patch", f"/products/{BIG}", {"json": {"stock": 1}}),
        ("delete", f"/products/{BIG}", {}),
        ("post", "/categories", {"json": {"name": "C", "slug": "c", "description": NUL}}),
        ("patch", f"/categories/{BIG}", {"json": {"name": "x"}}),
    ],
)
def test_admin_endpoints_reject_unstorable_values(client, admin_headers, method, path, kwargs):
    response = client.request(method.upper(), f"{API}{path}", headers=admin_headers, **kwargs)

    assert response.status_code == 422, response.text


def test_bounds_still_accept_the_largest_valid_values(client, product):
    assert client.get(f"{API}/products/{BIG - 1}").status_code == 404
    response = client.get(f"{API}/products", params={"offset": 100_000, "max_price": "99.99"})
    assert response.status_code == 200


def test_unicode_text_is_still_accepted(client):
    response = client.post(
        f"{API}/auth/register",
        json={"email": "ivan@example.com", "password": "supersecret1", "full_name": "Иван Петров"},
    )

    assert response.status_code == 201
    assert response.json()["full_name"] == "Иван Петров"


def test_database_data_errors_become_422(client, monkeypatch):
    """Safety net for anything the validators miss (on PostgreSQL: DataError -> was 500)."""

    def fail(*_args, **_kwargs):
        raise DataError(
            "SELECT ...", {"hashed_password": "$2b$12$secret"}, Exception("out of range")
        )

    monkeypatch.setattr(catalog, "get_product", fail)

    response = client.get(f"{API}/products/1")

    assert response.status_code == 422
    assert "secret" not in response.text
    assert response.headers["content-type"] == "application/json; charset=utf-8"


@pytest.mark.parametrize(
    "body",
    [
        b'{"role": "\\ud800"}',  # a lone surrogate: cannot be encoded as UTF-8
        b'{"role": NaN}',  # accepted by Python's JSON parser, but not JSON
        b'{"role": -Infinity}',
    ],
)
def test_unprintable_input_is_quoted_safely(client, body):
    """The 422 answer quotes the invalid input: that must not turn it into a 500."""
    response = client.post(
        f"{API}/auth/demo-login", content=body, headers={"Content-Type": "application/json"}
    )

    assert response.status_code == 422
    [error] = response.json()["detail"]
    assert error["loc"] == ["body", "role"]
    assert "NaN" not in response.text.replace('"NaN"', "")


def test_sql_errors_never_include_bound_parameters():
    """Bound values (password hashes, addresses) must not end up in tracebacks/logs."""
    assert app_engine.hide_parameters is True


# ---------- charset (DOC-2) ----------


@pytest.mark.parametrize(
    ("path", "status"),
    [
        ("/categories", 200),
        ("/products/999", 404),
        ("/products?limit=0", 422),
        ("/openapi.json", 200),
    ],
)
def test_json_responses_declare_utf8(client, path, status):
    response = client.get(f"{API}{path}")

    assert response.status_code == status
    assert response.headers["content-type"] == "application/json; charset=utf-8"


# ---------- indexes (BL-7) ----------


@pytest.mark.parametrize("table", ["order_items", "cart_items"])
def test_product_id_foreign_keys_are_indexed(table):
    indexed_columns = [index["column_names"] for index in inspect(engine).get_indexes(table)]

    assert ["product_id"] in indexed_columns
