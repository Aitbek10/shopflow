"""Optional Telegram notification about new orders (the HTTP calls are mocked)."""

import json
import logging
from decimal import Decimal

import httpx
import pytest
from pydantic import SecretStr

from app.core.config import Settings, settings
from app.db.session import get_db
from app.main import app
from app.services import notifications
from app.services.notifications import OrderNotice, format_amount, order_message
from tests.conftest import API, TestingSessionLocal

TOKEN = "123456:secret-bot-token"
CHAT_ID = "-1001234567890"
ADDRESS = "ул. Секретная, д. 7"


class FakeTelegram:
    """Records the requests; answers with ``status`` or raises ``error``."""

    def __init__(self, status: int = 200, error: Exception | None = None) -> None:
        self.status = status
        self.error = error
        self.requests: list[httpx.Request] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.error is not None:
            raise self.error
        return httpx.Response(self.status, json={"ok": self.status == 200})


@pytest.fixture
def telegram(monkeypatch) -> FakeTelegram:
    fake = FakeTelegram()
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", SecretStr(TOKEN))
    monkeypatch.setattr(settings, "TELEGRAM_CHAT_ID", CHAT_ID)
    monkeypatch.setattr(
        notifications,
        "_client",
        lambda: httpx.Client(transport=httpx.MockTransport(fake.handler), timeout=1),
    )
    return fake


def place_order(client, headers, product, quantity: int = 1):
    response = client.post(
        f"{API}/cart/items", json={"product_id": product.id, "quantity": quantity}, headers=headers
    )
    assert response.status_code == 200, response.text
    return client.post(
        f"{API}/orders",
        json={"shipping_address": ADDRESS, "contact_phone": "+7 900 000-00-00", "comment": "Hi"},
        headers=headers,
    )


def test_new_order_is_announced_without_personal_data(
    client, user_headers, create_product, telegram
):
    product = create_product(price="12490.00")

    response = place_order(client, user_headers, product, quantity=2)

    assert response.status_code == 201
    order_id = response.json()["id"]
    [request] = telegram.requests
    assert request.method == "POST"
    assert str(request.url) == f"https://api.telegram.org/bot{TOKEN}/sendMessage"
    payload = json.loads(request.content)
    assert payload == {
        "chat_id": CHAT_ID,
        "text": f"🛒 [Демо] Новый заказ #{order_id} на сумму 24\u00a0980 ₽ (2 шт.)",
    }
    for personal in (ADDRESS, "+7 900", "user@example.com", "Test User"):
        assert personal not in payload["text"]


@pytest.mark.parametrize(
    ("status", "error"),
    [
        (500, None),
        (401, None),
        (200, httpx.ConnectError(f"cannot reach https://api.telegram.org/bot{TOKEN}")),
        (200, httpx.ReadTimeout("timed out")),
        (200, RuntimeError(f"unexpected {TOKEN}")),
    ],
)
def test_failures_never_affect_the_order_nor_leak_the_token(
    client, user_headers, create_product, telegram, status, error, caplog
):
    telegram.status, telegram.error = status, error
    product = create_product()

    with caplog.at_level(logging.DEBUG):
        response = place_order(client, user_headers, product)

    assert response.status_code == 201
    assert len(telegram.requests) == 1
    assert client.get(f"{API}/orders", headers=user_headers).json()["total"] == 1
    assert "Telegram notification failed" in caplog.text
    assert TOKEN not in caplog.text
    assert "secret-bot-token" not in caplog.text


def test_httpx_request_log_hides_the_token(client, user_headers, create_product, telegram, caplog):
    with caplog.at_level(logging.DEBUG):
        assert place_order(client, user_headers, create_product()).status_code == 201

    assert "https://api.telegram.org/bot[Filtered]/sendMessage" in caplog.text
    assert TOKEN not in caplog.text


def test_no_notification_when_not_configured(client, user_headers, create_product, monkeypatch):
    def forbidden():
        raise AssertionError("Telegram must not be called")

    monkeypatch.setattr(notifications, "_client", forbidden)
    assert settings.telegram_enabled is False

    assert place_order(client, user_headers, create_product()).status_code == 201


def test_chat_id_alone_is_not_enough(monkeypatch):
    monkeypatch.setattr(settings, "TELEGRAM_CHAT_ID", CHAT_ID)
    assert settings.telegram_enabled is False
    assert notifications.send_telegram_message("hello") is False


def test_the_database_connection_is_free_while_telegram_is_called(
    client, user_headers, create_product, telegram, monkeypatch
):
    """FastAPI closes the session after the background tasks: a slow Telegram must not keep a
    pooled connection (and an open transaction) busy meanwhile."""
    sessions = []

    def tracked_db():
        with TestingSessionLocal() as session:
            sessions.append(session)
            yield session

    in_transaction = []
    monkeypatch.setitem(app.dependency_overrides, get_db, tracked_db)
    monkeypatch.setattr(
        notifications,
        "notify_new_order",
        lambda _notice: in_transaction.append(sessions[-1].in_transaction()),
    )

    assert place_order(client, user_headers, create_product()).status_code == 201

    assert in_transaction == [False]


def test_failed_checkout_sends_nothing(client, user_headers, telegram):
    response = client.post(
        f"{API}/orders", json={"shipping_address": ADDRESS}, headers=user_headers
    )
    assert response.status_code == 400  # empty cart
    assert telegram.requests == []


@pytest.mark.parametrize(
    ("amount", "text"),
    [
        (Decimal("24990.00"), "24\u00a0990"),
        (Decimal("990"), "990"),
        (Decimal("1234.5"), "1\u00a0234,50"),
        (Decimal("1234567.89"), "1\u00a0234\u00a0567,89"),
        (Decimal("0.00"), "0"),
    ],
)
def test_format_amount(amount, text):
    assert format_amount(amount) == text


def test_order_message():
    notice = OrderNotice(order_id=42, total=Decimal("4490.00"), quantity=3)
    assert order_message(notice) == "🛒 [Демо] Новый заказ #42 на сумму 4\u00a0490 ₽ (3 шт.)"


@pytest.mark.parametrize("value", ["", "   "])
def test_blank_settings_mean_off(value):
    config = Settings(
        ENVIRONMENT="test",
        TELEGRAM_BOT_TOKEN=value,
        TELEGRAM_CHAT_ID=value,
        SENTRY_DSN=value,
    )
    assert (config.TELEGRAM_BOT_TOKEN, config.TELEGRAM_CHAT_ID, config.SENTRY_DSN) == (
        None,
        None,
        None,
    )
    assert config.telegram_enabled is False


def test_token_is_not_shown_in_the_settings():
    config = Settings(ENVIRONMENT="test", TELEGRAM_BOT_TOKEN=TOKEN, TELEGRAM_CHAT_ID=CHAT_ID)
    assert config.telegram_enabled is True
    assert TOKEN not in repr(config)
