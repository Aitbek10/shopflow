"""Personal data is masked in every API response the read-only demo admin receives.

The demo admin is a shared account anybody can log into from the storefront, so it must never see
other people's personal data. The auth dependency (app.api.deps) marks such requests with
``hide_personal_data(request)``; ``DemoPrivacyMiddleware`` then rewrites the JSON response.
Doing it here, on the way out, covers every route at once, including routes added later that
reuse the same response models.

What is masked (keys of any JSON object, at any depth):

* ``email`` / ``full_name`` - unless the object is itself a demo account (``"is_demo": true``,
  e.g. the demo admin's own profile or a demo shopper: their names and addresses are generated);
* ``author_email`` / ``author_name`` of reviews (demo accounts cannot write reviews);
* ``shipping_address`` / ``contact_phone`` / ``comment`` of every order: even demo shoppers are
  real visitors, who may have typed real data at checkout.

Emails keep their shape (``a***@g***.com``), other values become ``HIDDEN``; null stays null.
Statistics, products, categories and promo codes are not personal data and stay as they are.
"""

import json
import logging

from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger("app.core.privacy")

HIDDEN = "Скрыто в демо-режиме"
STATE_KEY = "hide_personal_data"

_OWNER_FIELDS = frozenset({"email", "full_name"})
_ALWAYS_HIDDEN_FIELDS = frozenset(
    {"author_email", "author_name", "shipping_address", "contact_phone", "comment"}
)
_EMAIL_FIELDS = frozenset({"email", "author_email"})

type JsonValue = dict[str, JsonValue] | list[JsonValue] | str | int | float | bool | None


def hide_personal_data(request: Request) -> None:
    """Mask other people's personal data in the response to this request."""
    setattr(request.state, STATE_KEY, True)


def personal_data_hidden(scope: Scope) -> bool:
    state = scope.get("state")
    return isinstance(state, dict) and state.get(STATE_KEY) is True


def mask_email(email: str) -> str:
    """``ivan.petrov@gmail.com`` -> ``i***@g***.com``."""
    local, at, domain = email.partition("@")
    if not at or not local or not domain:
        return "***"
    host, dot, tld = domain.rpartition(".")
    if not dot or not host:
        return f"{local[0]}***@{domain[0]}***"
    return f"{local[0]}***@{host[0]}***.{tld}"


def _mask_field(name: str, value: JsonValue) -> JsonValue:
    if not isinstance(value, str) or not value:
        return value
    return mask_email(value) if name in _EMAIL_FIELDS else HIDDEN


def mask_personal_data(value: JsonValue) -> JsonValue:
    """A copy of a decoded JSON document with the personal data masked (see the module doc)."""
    if isinstance(value, list):
        return [mask_personal_data(item) for item in value]
    if not isinstance(value, dict):
        return value
    own_demo_account = value.get("is_demo") is True
    masked: dict[str, JsonValue] = {}
    for name, item in value.items():
        if name in _ALWAYS_HIDDEN_FIELDS or (name in _OWNER_FIELDS and not own_demo_account):
            masked[name] = _mask_field(name, item)
        else:
            masked[name] = mask_personal_data(item)
    return masked


def _is_json(message: Message) -> bool:
    for name, value in message.get("headers", []):
        if name.lower() == b"content-type":
            return value.split(b";", 1)[0].strip().lower() == b"application/json"
    return False


def _masked_body(body: bytes) -> bytes | None:
    """The masked JSON document, or None if the body is not valid JSON."""
    try:
        document: JsonValue = json.loads(body)
    except ValueError:
        return None
    # The same compact UTF-8 encoding as FastAPI's JSONResponse.
    return json.dumps(
        mask_personal_data(document), ensure_ascii=False, allow_nan=False, separators=(",", ":")
    ).encode("utf-8")


class DemoPrivacyMiddleware:
    """Rewrite JSON responses of requests marked with ``hide_personal_data``.

    Other responses are passed through untouched (no buffering).
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start: Message | None = None
        chunks: list[bytes] = []

        async def send_masked(message: Message) -> None:
            nonlocal start
            if message["type"] == "http.response.start":
                # The auth dependency has run by now (it runs before the endpoint).
                if personal_data_hidden(scope) and _is_json(message):
                    start = message  # held back until the whole body is masked
                    return
                await send(message)
                return
            if start is None or message["type"] != "http.response.body":
                await send(message)
                return

            chunks.append(message.get("body", b""))
            if message.get("more_body", False):
                return
            status = start["status"]
            body = _masked_body(b"".join(chunks))
            if body is None:
                # Fail closed: never let an unreadable body through unmasked.
                logger.error("Could not mask a response for the demo admin: not valid JSON")
                status, body = 500, b'{"detail":"Internal Server Error"}'
            headers = [
                (name, value)
                for name, value in start.get("headers", [])
                if name.lower() != b"content-length"
            ]
            headers.append((b"content-length", str(len(body)).encode("latin-1")))
            await send({**start, "status": status, "headers": headers})
            await send({"type": "http.response.body", "body": body, "more_body": False})

        await self.app(scope, receive, send_masked)
