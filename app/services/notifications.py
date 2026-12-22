"""Optional Telegram notification about every new order (demo: the orders are fictional).

On when both ``TELEGRAM_BOT_TOKEN`` and ``TELEGRAM_CHAT_ID`` are set. After an order has been
committed, the route schedules ``notify_new_order`` as a FastAPI background task: it runs after
the response has been sent, with a short timeout, so Telegram can never slow down or break a
checkout. The message carries no personal data (number, total and item count only).

The bot token is part of the Telegram API URL, so it must never reach a log: failures are logged
with the exception class and the HTTP status only, never with the URL or the exception text, and
the token is filtered out of httpx's own request log ("HTTP Request: POST https://...").
"""

import logging
from dataclasses import dataclass
from decimal import Decimal

import httpx

from app.core.config import settings
from app.models import Order

logger = logging.getLogger("app.services.notifications")

TELEGRAM_API_URL = "https://api.telegram.org"
TIMEOUT_SECONDS = 4.0
FILTERED = "[Filtered]"


class BotTokenFilter(logging.Filter):
    """Replaces the bot token in log records: httpx logs every request URL at INFO level."""

    def filter(self, record: logging.LogRecord) -> bool:
        if settings.TELEGRAM_BOT_TOKEN is None:
            return True
        token = settings.TELEGRAM_BOT_TOKEN.get_secret_value()
        message = record.getMessage()
        if token in message:
            record.msg = message.replace(token, FILTERED)
            record.args = ()
        return True


_bot_token_filter = BotTokenFilter()
logging.getLogger("httpx").addFilter(_bot_token_filter)


@dataclass(frozen=True, slots=True)
class OrderNotice:
    """What the notification tells about an order (no personal data)."""

    order_id: int
    total: Decimal
    quantity: int

    @classmethod
    def from_order(cls, order: Order) -> "OrderNotice":
        return cls(
            order_id=order.id,
            total=order.total_amount,
            quantity=sum(item.quantity for item in order.items),
        )


def format_amount(amount: Decimal) -> str:
    """``Decimal("24990.00")`` -> ``"24 990"``; ``Decimal("1234.5")`` -> ``"1 234,50"``."""
    whole = amount == amount.to_integral_value()
    text = f"{amount:,.0f}" if whole else f"{amount:,.2f}"
    # Russian style: a (non-breaking) space between thousands, a comma before the kopecks.
    return text.replace(",", "\u00a0").replace(".", ",")


def order_message(notice: OrderNotice) -> str:
    return (
        f"🛒 [Демо] Новый заказ #{notice.order_id} на сумму {format_amount(notice.total)} ₽ "
        f"({notice.quantity} шт.)"
    )


def _client() -> httpx.Client:
    return httpx.Client(timeout=TIMEOUT_SECONDS)


def send_telegram_message(text: str) -> bool:
    """Send ``text`` to TELEGRAM_CHAT_ID; True on success. Never raises."""
    if settings.TELEGRAM_BOT_TOKEN is None or settings.TELEGRAM_CHAT_ID is None:
        return False
    url = f"{TELEGRAM_API_URL}/bot{settings.TELEGRAM_BOT_TOKEN.get_secret_value()}/sendMessage"
    try:
        with _client() as client:
            response = client.post(url, json={"chat_id": settings.TELEGRAM_CHAT_ID, "text": text})
    except Exception as exc:
        # Only the class name: the text of an httpx error may contain the URL with the token.
        logger.warning("Telegram notification failed: %s", type(exc).__name__)
        return False
    if response.status_code != 200:
        logger.warning("Telegram notification failed: HTTP %d", response.status_code)
        return False
    return True


def notify_new_order(notice: OrderNotice) -> None:
    """Background task: tell the Telegram chat about a new order."""
    send_telegram_message(order_message(notice))
