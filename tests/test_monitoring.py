"""Optional Sentry error monitoring: off without SENTRY_DSN, privacy-preserving when on."""

from typing import Any

import pytest
import sentry_sdk
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration

from app import main
from app.core import monitoring
from app.core.config import Settings
from app.core.monitoring import FILTERED, SecretScrubber, init_sentry
from tests.conftest import API

DSN = "https://public-key@o1.ingest.example.invalid/1"
TOKEN = "123456:secret-bot-token"


@pytest.fixture
def sentry_init(monkeypatch) -> list[dict[str, Any]]:
    """Captures sentry_sdk.init calls instead of starting the SDK."""
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(monitoring.sentry_sdk, "init", lambda **kwargs: calls.append(kwargs))
    return calls


def test_off_without_dsn(sentry_init):
    assert init_sentry(Settings(ENVIRONMENT="test")) is False
    assert sentry_init == []


def test_app_starts_without_sentry(monkeypatch, sentry_init):
    monkeypatch.setattr(main.settings, "SENTRY_DSN", None)
    app = main.create_app()

    with TestClient(app) as client:
        assert client.get(f"{API}/health").status_code == 200
    assert sentry_init == []
    assert sentry_sdk.get_client().is_active() is False


def test_on_with_dsn(sentry_init):
    config = Settings(
        ENVIRONMENT="development",
        SENTRY_DSN=DSN,
        SENTRY_TRACES_SAMPLE_RATE=0.25,
        TELEGRAM_BOT_TOKEN=TOKEN,
    )

    assert init_sentry(config) is True

    [options] = sentry_init
    assert options["dsn"] == DSN
    assert options["environment"] == "development"
    assert options["release"] == f"shopflow@{config.VERSION}"
    assert options["send_default_pii"] is False
    assert options["traces_sample_rate"] == 0.25
    assert options["max_request_body_size"] == "never"
    assert options["include_local_variables"] is False
    assert {type(integration) for integration in options["integrations"]} == {
        StarletteIntegration,
        FastApiIntegration,
    }
    # No spans with the bot token in the URL, no trace headers sent to Telegram.
    [disabled] = options["disabled_integrations"]
    assert type(disabled) is HttpxIntegration
    # The hooks filter the Telegram token, in errors and in performance traces.
    for hook in ("before_send", "before_send_transaction"):
        event = options[hook]({"message": f"failed: {TOKEN}"}, {})
        assert event == {"message": f"failed: {FILTERED}"}


def test_invalid_dsn_never_stops_the_shop(caplog):
    secret = "not-a-dsn-but-maybe-a-secret"
    assert init_sentry(Settings(ENVIRONMENT="test", SENTRY_DSN=secret)) is False
    assert "SENTRY_DSN is not a valid Sentry DSN" in caplog.text
    assert secret not in caplog.text
    assert sentry_sdk.get_client().is_active() is False


def test_create_app_initialises_sentry_when_configured(monkeypatch, sentry_init):
    monkeypatch.setattr(main.settings, "SENTRY_DSN", SecretStr(DSN))
    main.create_app()
    assert len(sentry_init) == 1


@pytest.mark.parametrize("rate", [-0.1, 1.5])
def test_sample_rate_is_validated(rate):
    with pytest.raises(ValueError):
        Settings(ENVIRONMENT="test", SENTRY_TRACES_SAMPLE_RATE=rate)


def test_scrubber_filters_secrets_everywhere():
    scrubber = SecretScrubber([TOKEN, ""])
    event = {
        "exception": {"values": [{"value": f"https://api.telegram.org/bot{TOKEN}/sendMessage"}]},
        "extra": {"items": [TOKEN, 1, None, (TOKEN,)]},
        "level": "error",
    }

    assert scrubber.event(event, {}) == {
        "exception": {"values": [{"value": f"https://api.telegram.org/bot{FILTERED}/sendMessage"}]},
        "extra": {"items": [FILTERED, 1, None, [FILTERED]]},
        "level": "error",
    }


def test_telegram_breadcrumbs_are_dropped():
    scrubber = SecretScrubber([TOKEN])
    telegram = {"category": "httplib", "data": {"url": "https://api.telegram.org/bot.../x"}}
    other = {"category": "query", "message": f"SELECT 1 -- {TOKEN}"}

    assert scrubber.breadcrumb(telegram, {}) is None
    assert scrubber.breadcrumb(other, {}) == {
        "category": "query",
        "message": f"SELECT 1 -- {FILTERED}",
    }


def test_password_reset_tokens_are_never_sent():
    """/reset-password?token=... is a page of the storefront the API may serve itself, and the
    browser repeats its address in the Referer of the API calls made there."""
    link = "https://shop.example.com/reset-password?token=one-time-secret"
    event = {
        "request": {
            "method": "GET",
            "url": "https://shop.example.com/reset-password",
            "query_string": "token=one-time-secret",
            "cookies": {"a": "b"},
            "headers": {"Referer": link, "referer": link, "user-agent": "Mozilla/5.0"},
        },
        "logentry": {"message": f"opened {link}&x=1"},
        "level": "error",
    }

    assert SecretScrubber([]).event(event, {}) == {
        "request": {
            "method": "GET",
            "url": "https://shop.example.com/reset-password",
            "headers": {"user-agent": "Mozilla/5.0"},
        },
        "logentry": {
            "message": f"opened https://shop.example.com/reset-password?token={FILTERED}&x=1"
        },
        "level": "error",
    }


def test_the_demo_email_log_is_never_a_breadcrumb():
    crumb = {"category": "app.email", "message": "To: ivan@example.com", "level": "info"}
    assert SecretScrubber([]).breadcrumb(crumb, {}) is None
