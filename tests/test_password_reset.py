import logging
import re
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select

from app.core.config import Settings
from app.models import PasswordResetToken, User
from app.services import email as email_service
from app.services import password_reset
from tests.conftest import API, DEFAULT_PASSWORD, login

REQUEST = f"{API}/auth/password-reset/request"
CONFIRM = f"{API}/auth/password-reset/confirm"
NEW_PASSWORD = "brand-new-password"


class Outbox:
    def __init__(self) -> None:
        self.messages: list[email_service.EmailMessage] = []

    def send(self, message: email_service.EmailMessage) -> None:
        self.messages.append(message)

    def token(self) -> str:
        match = re.search(r"/reset-password\?token=([A-Za-z0-9_-]+)", self.messages[-1].body)
        assert match, self.messages[-1].body
        return match.group(1)


@pytest.fixture
def outbox(monkeypatch) -> Outbox:
    box = Outbox()
    monkeypatch.setattr(email_service, "email_sender", box)
    return box


def request_reset(client, email="user@example.com"):
    return client.post(REQUEST, json={"email": email})


def confirm(client, token, password=NEW_PASSWORD):
    return client.post(CONFIRM, json={"token": token, "new_password": password})


def token_count(db) -> int:
    return db.scalar(select(func.count()).select_from(PasswordResetToken))


# ---------- request ----------


def test_request_sends_link_and_stores_only_the_hash(client, db, user, outbox):
    response = request_reset(client, "  USER@example.com ")

    assert response.status_code == 202
    assert len(outbox.messages) == 1
    message = outbox.messages[0]
    assert message.to == "user@example.com"
    assert "/reset-password?token=" in message.body
    token = outbox.token()
    stored = db.scalar(select(PasswordResetToken))
    assert stored.token_hash != token
    assert len(stored.token_hash) == 64
    assert token not in str(stored.__dict__)


def test_same_answer_for_unknown_and_blocked_accounts(client, db, user, create_user, outbox):
    create_user("blocked@example.com", is_active=False)

    answers = [
        request_reset(client, email)
        for email in (
            "user@example.com",
            "nobody@example.com",
            "blocked@example.com",
        )
    ]

    assert {response.status_code for response in answers} == {202}
    assert len({response.text for response in answers}) == 1
    assert "demo" in answers[0].json()["detail"].lower()
    assert len(outbox.messages) == 1  # only the active, existing account
    assert token_count(db) == 1


def test_invalid_email_is_422(client):
    assert request_reset(client, "not-an-email").status_code == 422


def test_default_sender_only_logs_the_link(client, user, caplog):
    with caplog.at_level(logging.INFO, logger="app.email"):
        assert request_reset(client).status_code == 202

    records = [r for r in caplog.records if r.name == "app.email"]
    assert len(records) == 1
    text = records[0].getMessage()
    assert "not sent" in text
    assert re.search(r"\n/reset-password\?token=[A-Za-z0-9_-]{40,}", text)


def test_link_uses_public_base_url(client, user, outbox, monkeypatch):
    monkeypatch.setattr(password_reset.settings, "PUBLIC_BASE_URL", "https://shop.example.com")
    request_reset(client)
    assert "https://shop.example.com/reset-password?token=" in outbox.messages[0].body


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("", ""),
        ("https://shop.example.com/", "https://shop.example.com"),
        (" http://x.io ", "http://x.io"),
    ],
)
def test_public_base_url_setting(value, expected):
    settings = Settings(_env_file=None, ENVIRONMENT="test", PUBLIC_BASE_URL=value)
    assert expected == settings.PUBLIC_BASE_URL


@pytest.mark.parametrize("value", ["shop.example.com", "javascript:alert(1)", "ftp://x"])
def test_public_base_url_must_be_http(value):
    with pytest.raises(ValueError):
        Settings(_env_file=None, ENVIRONMENT="test", PUBLIC_BASE_URL=value)


def test_new_request_replaces_older_links(client, db, user, outbox):
    request_reset(client)
    old_token = outbox.token()
    request_reset(client)
    new_token = outbox.token()

    assert token_count(db) == 1
    assert confirm(client, old_token).status_code == 400
    assert confirm(client, new_token).status_code == 204


def test_requests_are_rate_limited_per_email(client, user, outbox):
    for _ in range(3):
        assert request_reset(client).status_code == 202

    response = request_reset(client)

    assert response.status_code == 429
    assert int(response.headers["Retry-After"]) >= 1
    assert response.json()["detail"] == "Too many requests, please try again later"
    assert len(outbox.messages) == 3
    # The limit is the same for unknown emails, so it reveals nothing either.
    for _ in range(3):
        assert request_reset(client, "nobody@example.com").status_code == 202
    assert request_reset(client, "nobody@example.com").status_code == 429


def test_requests_are_rate_limited_per_client(client, outbox):
    for n in range(10):
        assert request_reset(client, f"person{n}@example.com").status_code == 202
    assert request_reset(client, "person-x@example.com").status_code == 429


# ---------- confirm ----------


def test_reset_password(client, db, user, outbox):
    old_headers = login(client, user.email)
    request_reset(client)

    response = confirm(client, outbox.token())

    assert response.status_code == 204
    # Existing tokens are revoked; the new password works, the old one does not.
    assert client.get(f"{API}/users/me", headers=old_headers).status_code == 401
    assert (
        client.get(f"{API}/users/me", headers=login(client, user.email, NEW_PASSWORD)).status_code
        == 200
    )
    bad = client.post(
        f"{API}/auth/login", data={"username": user.email, "password": DEFAULT_PASSWORD}
    )
    assert bad.status_code == 401
    db.expire_all()
    assert db.scalar(select(PasswordResetToken.used_at)) is not None


def test_token_works_once(client, user, outbox):
    request_reset(client)
    token = outbox.token()
    assert confirm(client, token).status_code == 204

    response = confirm(client, token, "another-password-1")

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid or expired password reset token"


def test_expired_token(client, db, user, outbox):
    request_reset(client)
    record = db.scalar(select(PasswordResetToken))
    record.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()

    response = confirm(client, outbox.token())

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid or expired password reset token"
    login(client, user.email)  # password unchanged


def test_unknown_token(client):
    response = confirm(client, "x" * 43)
    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid or expired password reset token"


def test_blocked_user_cannot_reset(client, db, user, outbox):
    request_reset(client)
    db.get(User, user.id).is_active = False
    db.commit()

    assert confirm(client, outbox.token()).status_code == 400


@pytest.mark.parametrize(
    "payload",
    [
        {"token": "abc", "new_password": "short"},
        {"token": "abc", "new_password": "я" * 37},  # 74 bytes > 72
        {"token": "", "new_password": NEW_PASSWORD},
        {"token": "a" * 201, "new_password": NEW_PASSWORD},
        {"new_password": NEW_PASSWORD},
    ],
)
def test_confirm_validation(client, payload):
    assert client.post(CONFIRM, json=payload).status_code == 422


def test_reset_clears_failed_login_throttle(client, user, outbox):
    for _ in range(6):
        client.post(f"{API}/auth/login", data={"username": user.email, "password": "wrong-pass"})
    request_reset(client)

    assert confirm(client, outbox.token()).status_code == 204

    login(client, user.email, NEW_PASSWORD)  # not throttled any more


def test_reset_tokens_deleted_with_user(db, client, user, outbox):
    request_reset(client)
    db.delete(db.get(User, user.id))
    db.commit()
    assert token_count(db) == 0


def test_public_base_url_defaults_to_render_external_url(monkeypatch):
    # Render sets RENDER_EXTERNAL_URL for every web service: reset links get the full address.
    monkeypatch.delenv("PUBLIC_BASE_URL", raising=False)
    monkeypatch.setenv("RENDER_EXTERNAL_URL", "https://shopflow-demo.onrender.com/")
    assert Settings(_env_file=None, ENVIRONMENT="test").PUBLIC_BASE_URL == (
        "https://shopflow-demo.onrender.com"
    )
    # An explicit PUBLIC_BASE_URL wins.
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://shop.example.com")
    assert Settings(_env_file=None, ENVIRONMENT="test").PUBLIC_BASE_URL == (
        "https://shop.example.com"
    )
