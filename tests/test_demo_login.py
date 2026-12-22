"""One-click demo login: personal demo shoppers, the shared demo admin, demo account rules."""

import re

import pytest
from sqlalchemy import func, select

from app.core.config import settings
from app.models import PasswordResetToken, Review, User
from app.services import demo as demo_service
from app.services.demo_rules import (
    DEMO_ADMIN_EMAIL,
    is_reserved_demo_email,
    unusable_password_hash,
)
from tests.conftest import API, DEFAULT_PASSWORD, demo_login, login

DEMO_LOGIN = f"{API}/auth/demo-login"
ME = f"{API}/users/me"
SHOPPER_EMAIL = re.compile(r"^demo-shopper-[0-9a-f]{12}@example\.com$")


def me(client, headers) -> dict:
    response = client.get(ME, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


# ---------- availability ----------


def test_demo_login_is_off_by_default(client):
    assert client.get(DEMO_LOGIN).json() == {"enabled": False}
    response = client.post(DEMO_LOGIN, json={"role": "customer"})
    assert response.status_code == 404
    assert response.json() == {"detail": "Demo login is disabled"}


def test_status_reports_enabled(client, demo_login_enabled):
    response = client.get(DEMO_LOGIN)
    assert response.status_code == 200
    assert response.json() == {"enabled": True}


@pytest.mark.parametrize("payload", [{}, {"role": "root"}, {"role": None}, {"role": ""}])
def test_invalid_role_is_rejected(client, demo_login_enabled, payload):
    assert client.post(DEMO_LOGIN, json=payload).status_code == 422


def test_demo_logins_are_rate_limited_per_client(client, db, demo_login_enabled):
    for _ in range(demo_service.MAX_LOGINS_PER_CLIENT):
        assert client.post(DEMO_LOGIN, json={"role": "customer"}).status_code == 200

    response = client.post(DEMO_LOGIN, json={"role": "admin"})
    assert response.status_code == 429
    assert response.json() == {"detail": "Too many requests, please try again later"}
    assert int(response.headers["Retry-After"]) >= 1
    # The refused request created nothing.
    assert db.scalar(select(func.count()).select_from(User)) == demo_service.MAX_LOGINS_PER_CLIENT


def test_demo_logins_are_limited_altogether(client, db, demo_login_enabled, monkeypatch):
    """A client with many addresses cannot create an unlimited number of accounts."""
    monkeypatch.setattr(settings, "CLIENT_IP_HEADER", "CF-Connecting-IP")
    monkeypatch.setattr(demo_service.demo_logins_total, "_max_requests", 3)

    codes = [
        client.post(
            DEMO_LOGIN, json={"role": "customer"}, headers={"CF-Connecting-IP": f"203.0.113.{n}"}
        ).status_code
        for n in range(5)
    ]

    assert codes == [200, 200, 200, 429, 429]
    assert db.scalar(select(func.count()).select_from(User)) == 3


# ---------- demo shoppers ----------


def test_customer_gets_a_new_personal_demo_shopper_every_time(client, db, demo_login_enabled):
    first, second = demo_login(client), demo_login(client)

    profiles = [me(client, first), me(client, second)]
    assert profiles[0]["id"] != profiles[1]["id"]
    for profile in profiles:
        assert SHOPPER_EMAIL.match(profile["email"])
        assert profile["full_name"] == "Демо-покупатель"
        assert (profile["is_demo"], profile["is_admin"], profile["is_active"]) == (
            True,
            False,
            True,
        )


def test_demo_shoppers_never_share_a_cart(client, demo_login_enabled, create_product):
    product = create_product(stock=5)
    first, second = demo_login(client), demo_login(client)

    response = client.post(
        f"{API}/cart/items", json={"product_id": product.id, "quantity": 2}, headers=first
    )
    assert response.status_code == 200

    assert client.get(f"{API}/cart", headers=second).json()["items"] == []


def test_demo_shopper_can_shop_normally(client, demo_login_enabled, create_product):
    product = create_product(stock=5)
    headers = demo_login(client)

    client.post(f"{API}/cart/items", json={"product_id": product.id}, headers=headers)
    assert client.put(f"{API}/favorites/{product.id}", headers=headers).status_code == 204
    response = client.post(
        f"{API}/orders", json={"shipping_address": "Демо-адрес, 1"}, headers=headers
    )
    assert response.status_code == 201, response.text


def test_regular_accounts_are_not_demo(client, user_headers):
    assert me(client, user_headers)["is_demo"] is False


# ---------- the demo admin ----------


def test_admin_logs_into_one_shared_demo_admin(client, db, demo_login_enabled):
    first, second = demo_login(client, "admin"), demo_login(client, "admin")

    profiles = [me(client, first), me(client, second)]
    assert profiles[0] == profiles[1]
    assert profiles[0]["email"] == DEMO_ADMIN_EMAIL
    assert profiles[0]["full_name"] == "Демо-администратор"
    assert (profiles[0]["is_admin"], profiles[0]["is_demo"]) == (True, True)
    assert db.scalar(select(func.count()).select_from(User)) == 1


def test_demo_admin_can_read_admin_pages(client, demo_login_enabled):
    headers = demo_login(client, "admin")
    for path in ("/users", "/orders/all", "/reviews", "/promo-codes", "/stats/sales"):
        assert client.get(f"{API}{path}", headers=headers).status_code == 200, path


def test_reserved_demo_admin_email_taken_by_a_real_account_is_never_used(
    client, db, demo_login_enabled, create_user
):
    # E.g. registered before the reservation existed: it must not become the demo admin.
    create_user(DEMO_ADMIN_EMAIL, full_name="Someone")

    response = client.post(DEMO_LOGIN, json={"role": "admin"})

    assert response.status_code == 404
    assert response.json() == {"detail": "Demo login is disabled"}
    account = db.scalar(select(User).where(User.email == DEMO_ADMIN_EMAIL))
    assert (account.is_admin, account.is_demo) == (False, False)


def test_deactivated_demo_admin_cannot_be_logged_into(client, db, demo_login_enabled):
    demo_login(client, "admin")
    account = db.scalar(select(User).where(User.email == DEMO_ADMIN_EMAIL))
    account.is_active = False
    db.commit()

    assert client.post(DEMO_LOGIN, json={"role": "admin"}).status_code == 404


# ---------- demo account rules ----------


@pytest.mark.parametrize("role", ["customer", "admin"])
def test_password_login_never_works_for_demo_accounts(client, db, demo_login_enabled, role):
    headers = demo_login(client, role)
    email = me(client, headers)["email"]
    wrong = client.post(
        f"{API}/auth/login", data={"username": "nobody@example.com", "password": "whatever-1"}
    )

    for password in ("password123", unusable_password_hash()):
        response = client.post(f"{API}/auth/login", data={"username": email, "password": password})
        assert response.status_code == wrong.status_code == 401
        assert response.json() == wrong.json() == {"detail": "Incorrect email or password"}
    # The stored hash is not a usable password either.
    account = db.scalar(select(User).where(User.email == email))
    response = client.post(
        f"{API}/auth/login", data={"username": email, "password": account.hashed_password}
    )
    assert response.status_code == 401


def test_password_reset_for_demo_accounts_creates_nothing(client, db, demo_login_enabled):
    email = me(client, demo_login(client))["email"]

    response = client.post(f"{API}/auth/password-reset/request", json={"email": email})

    assert response.status_code == 202
    assert db.scalar(select(func.count()).select_from(PasswordResetToken)) == 0


@pytest.mark.parametrize(
    "payload",
    [{"full_name": "Hacker"}, {"password": "new-password-1", "current_password": "x"}, {}],
)
def test_demo_shopper_cannot_change_the_profile(client, demo_login_enabled, payload):
    headers = demo_login(client)

    response = client.patch(ME, json=payload, headers=headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "Demo accounts cannot be changed"}
    assert me(client, headers)["full_name"] == "Демо-покупатель"


def test_demo_shopper_cannot_write_reviews(client, db, demo_login_enabled, create_product):
    product = create_product()
    headers = demo_login(client)

    response = client.post(
        f"{API}/products/{product.id}/reviews", json={"rating": 5, "text": "Супер"}, headers=headers
    )
    assert response.status_code == 403
    assert response.json() == {"detail": "Demo accounts cannot write reviews"}

    # Nor edit one (e.g. a review that existed before the rule).
    user_id = me(client, headers)["id"]
    review = Review(product_id=product.id, user_id=user_id, rating=3)
    db.add(review)
    db.commit()
    response = client.patch(f"{API}/reviews/{review.id}", json={"rating": 5}, headers=headers)
    assert response.status_code == 403
    assert response.json() == {"detail": "Demo accounts cannot write reviews"}
    db.refresh(review)
    assert review.rating == 3


@pytest.mark.parametrize(
    "email",
    [
        DEMO_ADMIN_EMAIL,
        "Demo-Admin@Example.com",
        "demo-shopper-0123456789ab@example.com",
        "demo-shopper-anything@example.com",
    ],
)
def test_demo_emails_cannot_be_registered(client, email):
    response = client.post(
        f"{API}/auth/register", json={"email": email, "password": DEFAULT_PASSWORD}
    )
    assert response.status_code == 409
    assert response.json() == {"detail": "Email already registered"}


@pytest.mark.parametrize(
    ("email", "reserved"),
    [
        ("demo-admin@example.com", True),
        (" DEMO-SHOPPER-abc@EXAMPLE.COM ", True),
        ("demo-admin@example.org", False),
        ("demo-shopper@example.com", False),
        ("shopper-demo-1@example.com", False),
        ("demo-administrator@example.com", False),
    ],
)
def test_reserved_demo_emails(email, reserved):
    assert is_reserved_demo_email(email) is reserved


def test_unusable_password_hash_is_random_and_matches_nothing():
    first, second = unusable_password_hash(), unusable_password_hash()
    assert first != second
    assert first.startswith("!")


def test_real_admin_still_manages_demo_accounts(client, demo_login_enabled, admin_headers):
    shopper_id = me(client, demo_login(client))["id"]

    response = client.patch(
        f"{API}/users/{shopper_id}", json={"is_active": False}, headers=admin_headers
    )

    assert response.status_code == 200
    assert response.json()["is_active"] is False


def test_regular_login_still_works(client, user):
    assert login(client, user.email)
