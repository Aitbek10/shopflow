"""The client address behind proxies: the key of every per-client limit (demo login, login
throttle, password reset, promo codes)."""

import pytest
from pydantic import ValidationError

from app.core.config import Settings, settings
from app.services import demo as demo_service
from tests.conftest import API

DEMO_LOGIN = f"{API}/auth/demo-login"
HEADER = "CF-Connecting-IP"


@pytest.fixture
def behind_edge_proxy(monkeypatch, demo_login_enabled) -> None:
    monkeypatch.setattr(settings, "CLIENT_IP_HEADER", HEADER)


def demo_login_status(client, headers) -> int:
    return client.post(DEMO_LOGIN, json={"role": "admin"}, headers=headers).status_code


def use_up_the_limit(client, headers) -> None:
    for _ in range(demo_service.MAX_LOGINS_PER_CLIENT):
        assert demo_login_status(client, headers) == 200
    assert demo_login_status(client, headers) == 429


def test_visitors_behind_one_proxy_have_their_own_limits(client, behind_edge_proxy):
    use_up_the_limit(client, {HEADER: "203.0.113.7"})

    assert demo_login_status(client, {HEADER: "203.0.113.8"}) == 200


def test_the_header_is_ignored_unless_configured(client, demo_login_enabled):
    # Otherwise any client could pick its own address and never be limited.
    use_up_the_limit(client, {HEADER: "203.0.113.7"})

    assert demo_login_status(client, {HEADER: "203.0.113.8"}) == 429


def test_forwarded_for_never_replaces_the_configured_header(client, behind_edge_proxy):
    use_up_the_limit(client, {HEADER: "203.0.113.7"})

    headers = {HEADER: "203.0.113.7", "X-Forwarded-For": "198.51.100.1"}
    assert demo_login_status(client, headers) == 429


def test_an_ipv6_network_counts_as_one_client(client, behind_edge_proxy):
    use_up_the_limit(client, {HEADER: "2001:db8:1:2::1"})

    assert demo_login_status(client, {HEADER: "2001:db8:1:2:ffff:ffff:ffff:ffff"}) == 429
    assert demo_login_status(client, {HEADER: "2001:db8:1:3::1"}) == 200


def test_an_ipv4_address_mapped_to_ipv6_is_the_same_client(client, behind_edge_proxy):
    use_up_the_limit(client, {HEADER: "203.0.113.7"})

    assert demo_login_status(client, {HEADER: "::ffff:203.0.113.7"}) == 429


@pytest.mark.parametrize(
    "headers",
    [
        [],
        [(HEADER, "")],
        [(HEADER, "not-an-address")],
        [(HEADER, "203.0.113.7, 203.0.113.8")],
        [(HEADER, "203.0.113.7"), (HEADER, "203.0.113.8")],
    ],
)
def test_an_unusable_header_falls_back_to_the_connection(client, behind_edge_proxy, headers):
    use_up_the_limit(client, {})  # counted for the connection's own address

    assert demo_login_status(client, headers) == 429


@pytest.mark.parametrize("value", ["", "  "])
def test_blank_header_name_means_off(value):
    assert Settings(ENVIRONMENT="test", CLIENT_IP_HEADER=value).CLIENT_IP_HEADER is None


def test_header_name_is_validated():
    with pytest.raises(ValidationError):
        Settings(ENVIRONMENT="test", CLIENT_IP_HEADER="X Real IP:")
