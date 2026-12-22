"""One-click demo access for portfolio visitors: ``POST /auth/demo-login``.

* ``customer``: a NEW personal demo shopper for every login, so visitors never share a cart,
  favorites or orders. Email ``demo-shopper-<12 hex>@example.com``, no usable password.
* ``admin``: the one shared demo admin (``demo-admin@example.com``), created on first use. It is
  read-only and never sees other people's personal data (see app.services.demo_rules).

Off unless ``DEMO_LOGIN_ENABLED`` is true; at most ``MAX_LOGINS_PER_CLIENT`` logins per client
address and ``MAX_LOGINS_TOTAL`` altogether in ``LOGIN_WINDOW_SECONDS`` (in-memory speed bumps per
worker, like the login throttle). The total bounds how many accounts a client with many addresses
can create before the cleanup below removes them again.

Demo shoppers older than ``DEMO_ACCOUNT_TTL_HOURS`` are retired a few at a time at every demo
login (no background job needed, so an idle database can scale to zero):

1. the account is deactivated and its tokens are revoked (``token_version`` + 1);
2. its pending orders are cancelled by the normal order service, which gives the stock and the
   promo-code use back (a compare-and-set: concurrent cleanups cancel each order once);
3. its cart and favorites are deleted;
4. the account is deleted if it has no orders at all; otherwise it stays deactivated, so the
   sales history is kept.

Every step is idempotent, so concurrent demo logins (several workers) may run the cleanup at the
same time, and a cleanup interrupted half-way is finished by a later one. A failing cleanup is
logged and never stops the login itself.
"""

import logging
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import ColumnElement, Select, delete, exists, or_, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import CartItem, Favorite, Order, OrderStatus, User
from app.schemas.auth import DemoRole
from app.services import orders as order_service
from app.services.demo_rules import (
    DEMO_ADMIN_EMAIL,
    DEMO_ADMIN_NAME,
    DEMO_EMAIL_DOMAIN,
    DEMO_LOGIN_DISABLED,
    DEMO_SHOPPER_EMAIL_PREFIX,
    DEMO_SHOPPER_NAME,
    unusable_password_hash,
)
from app.services.rate_limit import RateLimiter
from app.services.users import get_user_by_email

logger = logging.getLogger("app.services.demo")

MAX_LOGINS_PER_CLIENT = 10
LOGIN_WINDOW_SECONDS = 15 * 60
demo_logins_per_client = RateLimiter(
    max_requests=MAX_LOGINS_PER_CLIENT, window_seconds=LOGIN_WINDOW_SECONDS
)
MAX_LOGINS_TOTAL = 300
demo_logins_total = RateLimiter(max_requests=MAX_LOGINS_TOTAL, window_seconds=LOGIN_WINDOW_SECONDS)

# How many expired demo shoppers one demo login retires at most (the next login continues).
CLEANUP_BATCH_SIZE = 10
# Random emails practically never collide; retry a few times anyway.
MAX_CREATE_ATTEMPTS = 3


def _disabled() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=DEMO_LOGIN_DISABLED)


def demo_login(db: Session, role: DemoRole, *, client: str = "") -> User:
    """The account a demo login with ``role`` signs into (404 if disabled, 429 if too often)."""
    if not settings.DEMO_LOGIN_ENABLED:
        raise _disabled()
    demo_logins_per_client.hit(f"client:{client}")
    demo_logins_total.hit("all")
    retire_expired_demo_shoppers(db)
    if role == DemoRole.ADMIN:
        return _demo_admin(db)
    return _new_demo_shopper(db)


def _new_demo_shopper(db: Session) -> User:
    for _ in range(MAX_CREATE_ATTEMPTS):
        user = User(
            email=f"{DEMO_SHOPPER_EMAIL_PREFIX}{secrets.token_hex(6)}@{DEMO_EMAIL_DOMAIN}",
            hashed_password=unusable_password_hash(),
            full_name=DEMO_SHOPPER_NAME,
            is_demo=True,
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # the random email is taken: try another one
            continue
        db.refresh(user)
        logger.info("Demo shopper %d created", user.id)
        return user
    raise RuntimeError("Could not create a demo shopper with a unique email")


def _demo_admin(db: Session) -> User:
    """The shared demo admin, created on first use (concurrent first logins are fine)."""
    user = get_user_by_email(db, DEMO_ADMIN_EMAIL)
    if user is None:
        db.add(
            User(
                email=DEMO_ADMIN_EMAIL,
                hashed_password=unusable_password_hash(),
                full_name=DEMO_ADMIN_NAME,
                is_admin=True,
                is_demo=True,
            )
        )
        try:
            db.commit()
            logger.info("Demo admin account created")
        except IntegrityError:
            db.rollback()  # created by a concurrent demo login
        user = get_user_by_email(db, DEMO_ADMIN_EMAIL)
    if user is None or not (user.is_demo and user.is_admin and user.is_active):
        # Never sign anybody into an account that is not the demo admin (e.g. one an operator
        # deactivated or demoted): fail closed.
        logger.warning("%s is not an active demo admin: demo admin login refused", DEMO_ADMIN_EMAIL)
        raise _disabled()
    return user


# ---------- cleanup of expired demo shoppers ----------


def _expired_demo_shoppers(cutoff: datetime) -> Select[tuple[int]]:
    """Expired demo shoppers that still need (part of) the cleanup, oldest first.

    Fully retired accounts (deactivated, only finished orders left, nothing in the cart or the
    favorites) are excluded, so they never fill the batch and block the ones behind them. So is
    the shared demo admin, even if an operator took its admin rights away: deleting it would let
    the next demo login create it again with admin rights.
    """
    has_orders = exists().where(Order.user_id == User.id)
    unfinished: ColumnElement[bool] = or_(
        User.is_active.is_(True),
        exists().where(Order.user_id == User.id, Order.status == OrderStatus.PENDING),
        exists().where(CartItem.user_id == User.id),
        exists().where(Favorite.user_id == User.id),
        ~has_orders,
    )
    return (
        select(User.id)
        .where(
            User.is_demo.is_(True),
            User.is_admin.is_(False),
            User.email != DEMO_ADMIN_EMAIL,
            User.created_at < cutoff,
            unfinished,
        )
        .order_by(User.id)
    )


def _cancel_pending_orders(db: Session, user_id: int) -> None:
    order_ids = db.scalars(
        select(Order.id)
        .where(Order.user_id == user_id, Order.status == OrderStatus.PENDING)
        .order_by(Order.id)
    ).all()
    for order_id in order_ids:
        # Every cancellation commits on its own; reload the order so its status is current.
        order = db.get(Order, order_id, populate_existing=True)
        if order is None or order.status != OrderStatus.PENDING:
            continue
        try:
            order_service.cancel_order(db, order)
        except HTTPException:
            continue  # paid or cancelled concurrently: nothing to give back


def _retire_demo_shopper(db: Session, user_id: int) -> None:
    # 1. Deactivate and revoke the tokens first: from now on the account cannot add anything.
    db.execute(
        update(User)
        .where(
            User.id == user_id,
            User.is_demo.is_(True),
            User.is_admin.is_(False),
            User.is_active.is_(True),
        )
        .values(is_active=False, token_version=User.token_version + 1)
        .execution_options(synchronize_session=False)
    )
    db.commit()

    # 2. Stock and promo-code uses held by unpaid orders go back.
    _cancel_pending_orders(db, user_id)

    # 3. Cart and favorites.
    db.execute(delete(CartItem).where(CartItem.user_id == user_id))
    db.execute(delete(Favorite).where(Favorite.user_id == user_id))
    db.commit()

    # 4. Without orders nothing refers to the account any more (reviews and reset tokens are
    # deleted by ON DELETE CASCADE). With orders it stays, deactivated, for the sales history.
    try:
        db.execute(
            delete(User)
            .where(User.id == user_id, ~exists().where(Order.user_id == user_id))
            .execution_options(synchronize_session=False)
        )
        db.commit()
    except IntegrityError:
        db.rollback()  # an order was placed at the last moment: keep the account


def retire_expired_demo_shoppers(
    db: Session, *, now: datetime | None = None, batch_size: int = CLEANUP_BATCH_SIZE
) -> int:
    """Retire up to ``batch_size`` expired demo shoppers; return how many were processed.

    Never raises: errors are logged and the remaining accounts are left for the next run.
    """
    cutoff = (now or datetime.now(UTC)) - timedelta(hours=settings.DEMO_ACCOUNT_TTL_HOURS)
    try:
        user_ids = db.scalars(_expired_demo_shoppers(cutoff).limit(batch_size)).all()
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Looking up expired demo shoppers failed")
        return 0

    retired = 0
    for user_id in user_ids:
        try:
            _retire_demo_shopper(db, user_id)
        except Exception:
            db.rollback()
            logger.exception("Cleaning up demo shopper %d failed", user_id)
            continue
        retired += 1
    if retired:
        logger.info("Retired %d expired demo shopper(s)", retired)
    return retired
