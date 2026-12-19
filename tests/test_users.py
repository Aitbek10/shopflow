from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.config import settings
from app.core.security import create_access_token
from tests.conftest import API, DEFAULT_PASSWORD, login

ME = f"{API}/users/me"
USERS = f"{API}/users"


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# ---------- authentication of /users/me ----------


def test_read_me(client, user, user_headers):
    response = client.get(ME, headers=user_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == user.id
    assert body["email"] == "user@example.com"
    assert body["full_name"] == "Test User"
    assert body["is_admin"] is False
    assert "created_at" in body
    assert "hashed_password" not in body


@pytest.mark.parametrize(
    "headers",
    [
        pytest.param({}, id="no-token"),
        pytest.param(bearer("garbage.token.value"), id="garbage-token"),
        pytest.param({"Authorization": "Basic dXNlcjpwYXNz"}, id="wrong-scheme"),
    ],
)
def test_read_me_unauthenticated(client, user, headers):
    response = client.get(ME, headers=headers)

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_read_me_expired_token(client, user):
    token = create_access_token(user.id, version=0, expires_delta=timedelta(minutes=-1))

    response = client.get(ME, headers=bearer(token))

    assert response.status_code == 401


def test_read_me_token_for_deleted_user(client, db, user):
    token = create_access_token(user.id, version=0)
    db.delete(user)
    db.commit()

    response = client.get(ME, headers=bearer(token))

    assert response.status_code == 401


def test_deactivated_user_token_is_rejected(client, db, user, user_headers):
    assert client.get(ME, headers=user_headers).status_code == 200

    user.is_active = False
    db.commit()

    response = client.get(ME, headers=user_headers)
    assert response.status_code == 403
    assert response.json()["detail"] == "Inactive user"


# ---------- PATCH /users/me ----------


def test_update_me_full_name(client, user_headers):
    response = client.patch(ME, json={"full_name": "Renamed"}, headers=user_headers)

    assert response.status_code == 200
    assert response.json()["full_name"] == "Renamed"
    assert client.get(ME, headers=user_headers).json()["full_name"] == "Renamed"


def test_update_me_password(client, user, user_headers):
    response = client.patch(
        ME,
        json={"password": "brand-new-pass", "current_password": DEFAULT_PASSWORD},
        headers=user_headers,
    )
    assert response.status_code == 200

    old = client.post(f"{API}/auth/login", data={"username": user.email, "password": "password123"})
    assert old.status_code == 401
    login(client, user.email, "brand-new-pass")


@pytest.mark.parametrize(
    "payload",
    [
        pytest.param({"password": "attacker-pass-1"}, id="missing-current-password"),
        pytest.param(
            {"password": "attacker-pass-1", "current_password": "wrong-password"},
            id="wrong-current-password",
        ),
    ],
)
def test_password_change_requires_current_password(client, user, user_headers, payload):
    """SEC-3: a stolen token alone must not be enough to take the account over."""
    response = client.patch(ME, json=payload, headers=user_headers)

    assert response.status_code == 400
    # Missing and wrong current password are indistinguishable.
    assert response.json()["detail"] == "Current password is missing or incorrect"
    login(client, user.email, DEFAULT_PASSWORD)
    assert client.get(ME, headers=user_headers).status_code == 200


def test_password_change_revokes_old_tokens_and_returns_a_new_one(client, user, user_headers):
    """SEC-3: changing the password must kick out whoever holds an old token."""
    other_session = login(client, user.email)

    response = client.patch(
        ME,
        json={"password": "brand-new-pass", "current_password": DEFAULT_PASSWORD},
        headers=user_headers,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["email"] == user.email
    assert body["token_type"] == "bearer"
    for old_headers in (user_headers, other_session):
        assert client.get(ME, headers=old_headers).status_code == 401
    new_headers = {"Authorization": f"Bearer {body['access_token']}"}
    assert client.get(ME, headers=new_headers).status_code == 200
    assert client.get(ME, headers=login(client, user.email, "brand-new-pass")).status_code == 200


def test_name_change_keeps_tokens_valid(client, user_headers):
    response = client.patch(ME, json={"full_name": "Renamed"}, headers=user_headers)

    assert response.status_code == 200
    assert response.json()["access_token"] is None
    assert client.get(ME, headers=user_headers).status_code == 200


def test_wrong_current_password_attempts_are_throttled(client, user, user_headers):
    payload = {"password": "attacker-pass-1", "current_password": "guess"}
    for _ in range(5):
        assert client.patch(ME, json=payload, headers=user_headers).status_code == 400

    response = client.patch(
        ME,
        json={"password": "attacker-pass-1", "current_password": DEFAULT_PASSWORD},
        headers=user_headers,
    )

    assert response.status_code == 429
    assert int(response.headers["retry-after"]) >= 1


@pytest.mark.parametrize(
    "claims",
    [
        pytest.param({}, id="no-version"),
        pytest.param({"ver": 1}, id="newer-version"),
        pytest.param({"ver": "0"}, id="string-version"),
        pytest.param({"ver": False}, id="bool-version"),
    ],
)
def test_token_with_wrong_version_is_rejected(client, user, claims):
    payload = {
        "sub": str(user.id),
        "type": "access",
        "exp": datetime.now(UTC) + timedelta(minutes=5),
        **claims,
    }
    token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)

    assert client.get(ME, headers=bearer(token)).status_code == 401


def test_update_me_ignores_privileged_fields(client, user_headers):
    response = client.patch(
        ME,
        json={"is_admin": True, "is_active": False, "email": "x@example.com"},
        headers=user_headers,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["is_admin"] is False
    assert body["is_active"] is True
    assert body["email"] == "user@example.com"


def test_update_me_short_password(client, user_headers):
    response = client.patch(ME, json={"password": "short"}, headers=user_headers)

    assert response.status_code == 422


# ---------- admin endpoints ----------


@pytest.mark.parametrize(
    ("method", "url"),
    [("get", USERS), ("get", f"{USERS}/1"), ("patch", f"{USERS}/1")],
)
def test_admin_endpoints_forbidden_for_regular_user(client, user_headers, method, url):
    kwargs = {"json": {"full_name": "x"}} if method == "patch" else {}

    response = client.request(method.upper(), url, headers=user_headers, **kwargs)

    assert response.status_code == 403
    assert response.json()["detail"] == "Admin privileges required"


def test_admin_endpoints_require_auth(client):
    assert client.get(USERS).status_code == 401


def test_list_users_pagination(client, create_user, admin, admin_headers):
    created = [create_user(f"user{i}@example.com") for i in range(5)]
    expected_ids = [admin.id, *(u.id for u in created)]

    response = client.get(USERS, params={"limit": 2, "offset": 1}, headers=admin_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 6
    assert body["limit"] == 2
    assert body["offset"] == 1
    assert [item["id"] for item in body["items"]] == expected_ids[1:3]


def test_list_users_defaults(client, admin_headers):
    body = client.get(USERS, headers=admin_headers).json()

    assert body["limit"] == 20
    assert body["offset"] == 0
    assert body["total"] == 1
    assert body["items"][0]["email"] == "admin@example.com"


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"offset": -1}])
def test_list_users_invalid_pagination(client, admin_headers, params):
    response = client.get(USERS, params=params, headers=admin_headers)

    assert response.status_code == 422


def test_admin_get_user(client, user, admin_headers):
    response = client.get(f"{USERS}/{user.id}", headers=admin_headers)

    assert response.status_code == 200
    assert response.json()["email"] == user.email


def test_admin_get_user_not_found(client, admin_headers):
    response = client.get(f"{USERS}/9999", headers=admin_headers)

    assert response.status_code == 404


def test_admin_update_user_not_found(client, admin_headers):
    response = client.patch(f"{USERS}/9999", json={"full_name": "x"}, headers=admin_headers)

    assert response.status_code == 404


def test_admin_update_other_user(client, db, user, admin_headers):
    response = client.patch(
        f"{USERS}/{user.id}",
        json={"full_name": "Promoted", "is_admin": True, "is_active": False},
        headers=admin_headers,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["full_name"] == "Promoted"
    assert body["is_admin"] is True
    assert body["is_active"] is False

    db.refresh(user)
    assert user.is_admin is True
    assert user.is_active is False


def test_admin_update_partial_keeps_other_fields(client, user, admin_headers):
    response = client.patch(f"{USERS}/{user.id}", json={"is_admin": True}, headers=admin_headers)

    body = response.json()
    assert body["is_admin"] is True
    assert body["is_active"] is True
    assert body["full_name"] == "Test User"


def test_admin_update_ignores_null_flags(client, user, admin_headers):
    response = client.patch(
        f"{USERS}/{user.id}", json={"is_active": None, "is_admin": None}, headers=admin_headers
    )

    assert response.status_code == 200
    assert response.json()["is_active"] is True


def test_deactivated_by_admin_cannot_use_token_or_login(client, user, user_headers, admin_headers):
    client.patch(f"{USERS}/{user.id}", json={"is_active": False}, headers=admin_headers)

    assert client.get(ME, headers=user_headers).status_code == 403
    response = client.post(
        f"{API}/auth/login", data={"username": user.email, "password": "password123"}
    )
    assert response.status_code == 403


def test_deactivation_revokes_tokens_for_good(client, user, user_headers, admin_headers):
    client.patch(f"{USERS}/{user.id}", json={"is_active": False}, headers=admin_headers)
    client.patch(f"{USERS}/{user.id}", json={"is_active": True}, headers=admin_headers)

    # Re-activation does not bring the old token back; a fresh login works.
    assert client.get(ME, headers=user_headers).status_code == 401
    assert client.get(ME, headers=login(client, user.email)).status_code == 200


def test_revoking_admin_rights_revokes_tokens(client, create_user, admin_headers):
    other_admin = create_user("second-admin@example.com", is_admin=True)
    other_headers = login(client, other_admin.email)
    assert client.get(USERS, headers=other_headers).status_code == 200

    response = client.patch(
        f"{USERS}/{other_admin.id}", json={"is_admin": False}, headers=admin_headers
    )

    assert response.status_code == 200
    assert client.get(ME, headers=other_headers).status_code == 401
    assert client.get(USERS, headers=login(client, other_admin.email)).status_code == 403


def test_promotion_keeps_tokens_valid(client, user, user_headers, admin_headers):
    client.patch(f"{USERS}/{user.id}", json={"is_admin": True}, headers=admin_headers)

    assert client.get(USERS, headers=user_headers).status_code == 200


@pytest.mark.parametrize("payload", [{"is_active": False}, {"is_admin": False}])
def test_admin_cannot_demote_or_deactivate_self(client, db, admin, admin_headers, payload):
    response = client.patch(f"{USERS}/{admin.id}", json=payload, headers=admin_headers)

    assert response.status_code == 400
    db.refresh(admin)
    assert admin.is_active is True
    assert admin.is_admin is True


def test_admin_can_update_own_name(client, admin, admin_headers):
    response = client.patch(
        f"{USERS}/{admin.id}",
        json={"full_name": "Chief", "is_admin": True, "is_active": True},
        headers=admin_headers,
    )

    assert response.status_code == 200
    assert response.json()["full_name"] == "Chief"
