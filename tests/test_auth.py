import pytest
from sqlalchemy import select

from app.core.security import decode_access_token, verify_password
from app.models.user import User
from app.services.login_throttle import LoginThrottle
from tests.conftest import API, DEFAULT_PASSWORD, login

REGISTER = f"{API}/auth/register"
LOGIN = f"{API}/auth/login"


# ---------- register ----------


def test_register_success(client, db):
    response = client.post(
        REGISTER,
        json={"email": "new@example.com", "password": "secret-pass", "full_name": "New User"},
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["email"] == "new@example.com"
    assert body["full_name"] == "New User"
    assert body["is_active"] is True
    assert body["is_admin"] is False
    assert "password" not in body
    assert "hashed_password" not in body

    stored = db.scalar(select(User).where(User.email == "new@example.com"))
    assert stored is not None
    assert stored.hashed_password != "secret-pass"
    assert verify_password("secret-pass", stored.hashed_password)


@pytest.mark.parametrize("email", ["Mixed.Case@Example.COM", "  Mixed.Case@Example.COM "])
def test_register_normalizes_email(client, email):
    response = client.post(REGISTER, json={"email": email, "password": "x" * 8})

    assert response.status_code == 201, response.text
    assert response.json()["email"] == "mixed.case@example.com"
    assert login(client, "mixed.case@example.com", "x" * 8)


def test_register_cannot_create_admin(client):
    response = client.post(
        REGISTER, json={"email": "sneaky@example.com", "password": "password123", "is_admin": True}
    )

    assert response.status_code == 201
    assert response.json()["is_admin"] is False


@pytest.mark.parametrize("email", ["user@example.com", "USER@Example.com"])
def test_register_duplicate_email(client, user, email):
    response = client.post(REGISTER, json={"email": email, "password": "password123"})

    assert response.status_code == 409
    assert response.json()["detail"] == "Email already registered"


@pytest.mark.parametrize(
    "payload",
    [
        pytest.param({"email": "not-an-email", "password": "password123"}, id="invalid-email"),
        pytest.param({"email": "a@example.com", "password": "short"}, id="short-password"),
        pytest.param({"email": "a@example.com", "password": "a" * 73}, id="too-many-chars"),
        # 40 Cyrillic letters = 80 UTF-8 bytes: fits max_length but exceeds bcrypt's 72 bytes.
        pytest.param({"email": "a@example.com", "password": "я" * 40}, id="too-many-bytes"),
        pytest.param({"password": "password123"}, id="missing-email"),
    ],
)
def test_register_validation_errors(client, payload):
    response = client.post(REGISTER, json=payload)

    assert response.status_code == 422


# ---------- login ----------


def test_login_success(client, user):
    response = client.post(LOGIN, data={"username": user.email, "password": "password123"})

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["token_type"] == "bearer"
    claims = decode_access_token(body["access_token"])
    assert claims["sub"] == str(user.id)
    assert claims["ver"] == user.token_version


def test_login_is_case_insensitive(client, user):
    response = client.post(
        LOGIN, data={"username": "  USER@Example.com ", "password": "password123"}
    )

    assert response.status_code == 200, response.text


def test_register_then_login(client):
    client.post(REGISTER, json={"email": "Flow@Example.com", "password": "password123"})

    headers = login(client, "flow@example.com")

    me = client.get(f"{API}/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "flow@example.com"


@pytest.mark.parametrize(
    ("username", "password"),
    [
        pytest.param("user@example.com", "wrong-password", id="wrong-password"),
        pytest.param("nobody@example.com", "password123", id="unknown-email"),
    ],
)
def test_login_bad_credentials(client, user, username, password):
    response = client.post(LOGIN, data={"username": username, "password": password})

    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect email or password"
    assert response.headers["www-authenticate"] == "Bearer"


def test_login_inactive_user(client, create_user):
    create_user("inactive@example.com", is_active=False)

    response = client.post(
        LOGIN, data={"username": "inactive@example.com", "password": "password123"}
    )

    assert response.status_code == 403
    assert response.json()["detail"] == "Inactive user"


def test_login_inactive_user_with_wrong_password_is_401(client, create_user):
    create_user("inactive@example.com", is_active=False)

    response = client.post(LOGIN, data={"username": "inactive@example.com", "password": "nope1234"})

    assert response.status_code == 401


def test_login_requires_form_fields(client):
    response = client.post(LOGIN, data={"username": "user@example.com"})

    assert response.status_code == 422


@pytest.mark.parametrize(
    "form",
    [
        pytest.param({"username": "user@example.com\x00", "password": "password123"}, id="email"),
        pytest.param({"username": "user@example.com", "password": "pass\x00word"}, id="password"),
    ],
)
def test_login_with_nul_character_is_401_not_500(client, user, form):
    response = client.post(LOGIN, data=form)

    assert response.status_code == 401


# ---------- brute-force throttling (SEC-4) ----------


def _fail_login(client, email: str = "user@example.com"):
    return client.post(LOGIN, data={"username": email, "password": "wrong-password"})


def test_login_is_throttled_after_repeated_failures(client, user):
    for _ in range(5):
        assert _fail_login(client).status_code == 401

    # Refused before the password is even checked - also the correct one.
    response = client.post(LOGIN, data={"username": user.email, "password": DEFAULT_PASSWORD})

    assert response.status_code == 429
    assert response.json()["detail"] == "Too many failed attempts, please try again later"
    assert int(response.headers["retry-after"]) >= 1


def test_login_throttle_is_per_account(client, user, create_user):
    create_user("other@example.com")
    for _ in range(5):
        _fail_login(client)

    assert (
        client.post(
            LOGIN, data={"username": "other@example.com", "password": DEFAULT_PASSWORD}
        ).status_code
        == 200
    )


def test_successful_login_resets_failure_count(client, user):
    for _ in range(4):
        _fail_login(client)
    login(client, user.email)

    for _ in range(4):
        assert _fail_login(client).status_code == 401
    assert _fail_login(client).status_code == 401  # 5th failure: still 401, then throttled


def test_unknown_emails_are_throttled_too(client):
    for _ in range(5):
        assert _fail_login(client, "ghost@example.com").status_code == 401

    assert _fail_login(client, "ghost@example.com").status_code == 429


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_throttle_backoff_grows_and_is_capped():
    clock = FakeClock()
    throttle = LoginThrottle(free_attempts=3, base_delay=1, max_delay=8, clock=clock)
    key = ("victim@example.com", "198.51.100.7")

    delays = []
    for _ in range(7):
        throttle.failure(key)
        delays.append(throttle.retry_after(key))

    assert delays == [0, 0, 1, 2, 4, 8, 8]
    clock.now += 8
    assert throttle.retry_after(key) == 0


def test_throttle_isolates_clients_and_forgets_old_failures():
    clock = FakeClock()
    throttle = LoginThrottle(free_attempts=1, forget_after=60, clock=clock)
    attacker = ("admin@example.com", "203.0.113.1")
    owner = ("admin@example.com", "198.51.100.2")

    throttle.failure(attacker)
    assert throttle.retry_after(attacker) > 0
    assert throttle.retry_after(owner) == 0  # the real admin is never locked out

    clock.now += 61
    assert throttle.retry_after(attacker) == 0


def test_throttle_memory_is_bounded():
    throttle = LoginThrottle(free_attempts=1, max_keys=3)
    for i in range(10):
        throttle.failure((f"user{i}@example.com", "203.0.113.1"))

    assert throttle.retry_after(("user0@example.com", "203.0.113.1")) == 0
    assert throttle.retry_after(("user9@example.com", "203.0.113.1")) > 0
