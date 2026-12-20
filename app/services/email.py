"""Outgoing email, pluggable.

ShopFlow is a demo: it never sends real email. The default sender only writes the message to the
application log (logger ``app.email``, level INFO), so e.g. a password-reset link can be picked up
from ``docker compose logs api`` or the Render logs. A real deployment would replace
``email_sender`` with an SMTP / provider implementation of :class:`EmailSender`.
"""

import logging
from dataclasses import dataclass
from typing import Protocol

logger = logging.getLogger("app.email")


@dataclass(frozen=True, slots=True)
class EmailMessage:
    to: str
    subject: str
    body: str


class EmailSender(Protocol):
    def send(self, message: EmailMessage) -> None: ...


class LoggingEmailSender:
    """Demo sender: logs the message instead of sending it."""

    def send(self, message: EmailMessage) -> None:
        logger.info(
            "DEMO email (not sent, log only)\nTo: %s\nSubject: %s\n\n%s",
            message.to,
            message.subject,
            message.body,
        )


email_sender: EmailSender = LoggingEmailSender()


def send_email(message: EmailMessage) -> None:
    """Send through the configured sender; a failure is logged, never raised to the client."""
    try:
        email_sender.send(message)
    except Exception:
        logger.exception("Sending an email failed")
