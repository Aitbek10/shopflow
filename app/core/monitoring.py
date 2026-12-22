"""Optional error monitoring with Sentry: off unless ``SENTRY_DSN`` is set.

Privacy first (this is a public demo):

* ``send_default_pii=False``: no IP addresses, cookies or user details;
* no request bodies (``max_request_body_size="never"``: checkout bodies hold addresses) and no
  local variables of stack frames (they may hold tokens or personal data);
* no query strings and no Referer header: ``/reset-password?token=...`` holds a password-reset
  token, and the browser repeats that address in the Referer of the API calls the page makes;
* the demo "emails" (logger ``app.email``) hold an address and a reset link: never recorded;
* the Telegram bot token is part of the Telegram API URL: the httpx integration is off (it would
  record the URL in performance traces and send our trace headers to Telegram), breadcrumbs that
  mention the Telegram API are dropped, and the token is filtered out of anything else.

The hooks run for errors (``before_send``) AND for traces (``before_send_transaction``).
"""

import logging
import re
from collections.abc import Sequence
from typing import cast

import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.types import Breadcrumb, BreadcrumbHint, Event, Hint
from sentry_sdk.utils import BadDsn

from app.core.config import Settings

logger = logging.getLogger("app.core.monitoring")

FILTERED = "[Filtered]"
TELEGRAM_API_HOST = "api.telegram.org"
EMAIL_LOGGER = "app.email"

# "?token=..." of a password-reset link, wherever a URL shows up.
_TOKEN_PARAMETER = re.compile(r"(?<=[?&]token=)[^&#\s\"'<>]+")
# Parts of the request that are never sent (bodies and cookies are off anyway).
_PRIVATE_REQUEST_FIELDS = ("query_string", "cookies", "data", "env")


def _redact(value: object, secrets: Sequence[str]) -> object:
    """A copy of ``value`` (JSON-like data) with every secret replaced by FILTERED."""
    if isinstance(value, str):
        for secret in secrets:
            value = value.replace(secret, FILTERED)
        return _TOKEN_PARAMETER.sub(FILTERED, value)
    if isinstance(value, dict):
        return {key: _redact(item, secrets) for key, item in value.items()}
    if isinstance(value, list | tuple):
        return [_redact(item, secrets) for item in value]
    return value


def _mentions(value: object, needle: str) -> bool:
    if isinstance(value, str):
        return needle in value
    if isinstance(value, dict):
        return any(_mentions(item, needle) for item in value.values())
    if isinstance(value, list | tuple):
        return any(_mentions(item, needle) for item in value)
    return False


def _public_request(request: object) -> object:
    """The ``request`` part of an event without its query string, cookies, body and Referer."""
    if not isinstance(request, dict):
        return request
    public = {key: item for key, item in request.items() if key not in _PRIVATE_REQUEST_FIELDS}
    headers = public.get("headers")
    if isinstance(headers, dict):
        public["headers"] = {
            name: value for name, value in headers.items() if name.lower() != "referer"
        }
    return public


class SecretScrubber:
    """``before_send(_transaction)`` / ``before_breadcrumb`` hooks: no secrets go to Sentry."""

    def __init__(self, secrets: Sequence[str]) -> None:
        self._secrets = tuple(secret for secret in secrets if secret)

    def event(self, event: Event, _hint: Hint) -> Event | None:
        public = {
            key: _public_request(value) if key == "request" else value
            for key, value in event.items()
        }
        return cast(Event, _redact(public, self._secrets))

    def breadcrumb(self, crumb: Breadcrumb, _hint: BreadcrumbHint) -> Breadcrumb | None:
        if _mentions(crumb, TELEGRAM_API_HOST):
            return None  # the URL of a Telegram API request contains the bot token
        if crumb.get("category") == EMAIL_LOGGER:
            return None  # the demo "email": an address and a password-reset link
        return cast(Breadcrumb, _redact(crumb, self._secrets))


def init_sentry(config: Settings) -> bool:
    """Start the Sentry SDK if ``SENTRY_DSN`` is set; return whether it was started.

    Monitoring is optional: a mistyped DSN is logged and must not keep the shop from starting.
    """
    if config.SENTRY_DSN is None:
        return False
    secrets = [config.SENTRY_DSN.get_secret_value()]
    if config.TELEGRAM_BOT_TOKEN is not None:
        secrets.append(config.TELEGRAM_BOT_TOKEN.get_secret_value())
    scrubber = SecretScrubber(secrets)
    try:
        sentry_sdk.init(
            dsn=config.SENTRY_DSN.get_secret_value(),
            environment=config.ENVIRONMENT,
            release=f"shopflow@{config.VERSION}",
            send_default_pii=False,
            traces_sample_rate=config.SENTRY_TRACES_SAMPLE_RATE,
            max_request_body_size="never",
            include_local_variables=False,
            integrations=[StarletteIntegration(), FastApiIntegration()],
            disabled_integrations=[HttpxIntegration()],
            before_send=scrubber.event,
            before_send_transaction=scrubber.event,
            before_breadcrumb=scrubber.breadcrumb,
        )
    except BadDsn:
        logger.error("SENTRY_DSN is not a valid Sentry DSN: error monitoring is off")
        return False
    return True
