"""Rules for the accounts of the one-click demo login (see app.services.demo).

Kept free of other service imports: the auth dependency and the user, review and password-reset
services all check these rules.

* Demo accounts never log in with a password (they have none: the stored hash matches nothing)
  and cannot reset it, change their profile or write reviews.
* The shared demo admin is read-only: every request that could change something is refused in
  the auth dependency (app.api.deps), and the personal data of other people is masked in every
  response it receives (app.core.privacy).
"""

import secrets

from fastapi import HTTPException, status

from app.models.user import User

DEMO_EMAIL_DOMAIN = "example.com"
DEMO_ADMIN_EMAIL = f"demo-admin@{DEMO_EMAIL_DOMAIN}"
DEMO_ADMIN_NAME = "Демо-администратор"
DEMO_SHOPPER_EMAIL_PREFIX = "demo-shopper-"
DEMO_SHOPPER_NAME = "Демо-покупатель"

# Error details (stable: the storefront translates them).
DEMO_LOGIN_DISABLED = "Demo login is disabled"
DEMO_ADMIN_READ_ONLY = "Demo admin is read-only"
DEMO_ACCOUNT_READ_ONLY = "Demo accounts cannot be changed"
DEMO_CANNOT_REVIEW = "Demo accounts cannot write reviews"


def is_demo_admin(user: User) -> bool:
    return user.is_demo and user.is_admin


def is_reserved_demo_email(email: str) -> bool:
    """Addresses the demo login hands out: nobody may register them."""
    local, _, domain = email.strip().lower().partition("@")
    if domain != DEMO_EMAIL_DOMAIN:
        return False
    return f"{local}@{domain}" == DEMO_ADMIN_EMAIL or local.startswith(DEMO_SHOPPER_EMAIL_PREFIX)


def unusable_password_hash() -> str:
    """A stored "hash" that no password matches: not bcrypt at all (like a locked Unix account,
    it starts with "!"), random so that no two accounts share it."""
    return "!" + secrets.token_hex(16)


def ensure_not_demo(user: User, detail: str) -> None:
    """403 with ``detail`` for demo accounts."""
    if user.is_demo:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)
