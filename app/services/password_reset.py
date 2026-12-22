"""'Forgot password': one-time reset links.

* A request always gets the same answer, whether or not the email is registered (or blocked, or
  a demo account, which never gets a link), so the endpoint cannot be used to find out who has an
  account. Requests are rate-limited per email
  and per client address (also for unknown emails, for the same reason).
* Only the SHA-256 of a token is stored: a database leak does not leak usable links. A new
  request replaces the user's previous tokens; a token works once and only until it expires.
* A successful reset revokes every access token issued so far (``token_version``).
* Demo: the "email" with the link only goes to the server log (see app.services.email).
"""

import hashlib
import logging
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any, cast

from fastapi import HTTPException, status
from sqlalchemy import CursorResult, delete, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models import PasswordResetToken, User
from app.services.email import EmailMessage, send_email
from app.services.login_throttle import login_throttle
from app.services.rate_limit import RateLimiter
from app.services.users import get_user_by_email, normalize_email

logger = logging.getLogger("app.services.password_reset")

# Reset requests: at most 3 per email and 10 per client address in 15 minutes.
reset_requests_per_email = RateLimiter(max_requests=3, window_seconds=15 * 60)
reset_requests_per_client = RateLimiter(max_requests=10, window_seconds=15 * 60)

INVALID_TOKEN_DETAIL = "Invalid or expired password reset token"


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def reset_link(token: str) -> str:
    return f"{settings.PUBLIC_BASE_URL}/reset-password?token={token}"


def request_reset(db: Session, email: str, *, client: str = "") -> None:
    """Create a reset token for an active account and 'email' the link (demo: log it)."""
    normalized = normalize_email(email)
    reset_requests_per_client.hit(f"client:{client}")
    reset_requests_per_email.hit(f"email:{normalized}")

    user = get_user_by_email(db, normalized)
    if user is None or not user.is_active or user.is_demo:
        return  # same answer as for an existing account (demo accounts have no password)

    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    ttl = settings.PASSWORD_RESET_TOKEN_TTL_MINUTES
    # Only the newest link works: older ones (used or not) are dropped.
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id == user.id))
    db.add(
        PasswordResetToken(
            user_id=user.id, token_hash=_hash(token), expires_at=now + timedelta(minutes=ttl)
        )
    )
    db.commit()

    send_email(
        EmailMessage(
            to=user.email,
            subject="ShopFlow: восстановление пароля",
            body=(
                "Здравствуйте!\n\n"
                "Кто-то (возможно, вы) запросил смену пароля в демо-магазине ShopFlow.\n"
                f"Чтобы задать новый пароль, откройте ссылку (действует {ttl} мин.):\n"
                f"{reset_link(token)}\n\n"
                "Если вы не запрашивали смену пароля, просто проигнорируйте это письмо.\n"
                "Это демо-проект: письмо не отправляется, оно записано только в лог сервера."
            ),
        )
    )


def confirm_reset(db: Session, token: str, new_password: str) -> None:
    """Set a new password with a valid token; 400 with one generic detail otherwise."""
    invalid = HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=INVALID_TOKEN_DETAIL)
    token_hash = _hash(token)
    now = datetime.now(UTC)

    record = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )
    if record is None:
        raise invalid
    user = db.get(User, record.user_id)
    if user is None or not user.is_active or user.is_demo:
        raise invalid

    try:
        # Compare-and-set: of two concurrent requests with the same token only one gets here.
        used = db.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.id == record.id,
                PasswordResetToken.used_at.is_(None),
                PasswordResetToken.expires_at > now,
            )
            .values(used_at=now)
            .execution_options(synchronize_session=False)
        )
        if cast(CursorResult[Any], used).rowcount != 1:
            raise invalid
        # Any other link of this user stops working too.
        db.execute(
            delete(PasswordResetToken).where(
                PasswordResetToken.user_id == user.id, PasswordResetToken.id != record.id
            )
        )
        user.hashed_password = hash_password(new_password)
        # Revoke every access token issued so far (atomic SQL increment).
        user.token_version = User.token_version + 1
        db.commit()
    except Exception:
        db.rollback()
        raise

    # The owner proved access to the mailbox: forget their failed login attempts.
    login_throttle.forget_account(user.email)
    logger.info("Password of user %d was reset with a reset link", user.id)
