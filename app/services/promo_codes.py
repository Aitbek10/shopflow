"""Promo codes: admin management, validation and redemption at checkout.

Redemption is race-safe: ``used_count`` is only incremented by a conditional ``UPDATE`` that
also checks ``used_count < max_uses``, so concurrent checkouts can never use a code more often
than allowed. Cancelling an order gives the use back (``used_count - 1``, never below 0).
One use per customer: a user may not have two non-cancelled orders with the same code (checkout
holds a lock on the user row, so two parallel checkouts of one user cannot both pass the check).

Guessing codes is slowed down like password guessing: after ``FREE_FAILED_ATTEMPTS`` unknown codes
from the same account and client, further attempts get 429 for a growing delay.
"""

from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, cast

from fastapi import HTTPException, status
from sqlalchemy import CursorResult, exists, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import DiscountType, Order, OrderStatus, PromoCode, User
from app.schemas.promo_code import (
    PromoCodeCreate,
    PromoCodeQuote,
    PromoCodeUpdate,
    check_promo_rules,
    normalize_code,
)
from app.services.login_throttle import LoginThrottle

FREE_FAILED_ATTEMPTS = 10
promo_code_throttle = LoginThrottle(free_attempts=FREE_FAILED_ATTEMPTS)

CENT = Decimal("0.01")

# Error details (stable: the storefront translates them).
NOT_FOUND = "Promo code not found"
NOT_STARTED = "Promo code is not active yet"
EXPIRED = "Promo code has expired"
USAGE_LIMIT = "Promo code usage limit reached"
ALREADY_USED = "You have already used this promo code"
BELOW_MINIMUM = "Order total is below the minimum for this promo code"

_REQUIRED_FIELDS = ("discount_type", "value", "min_order_total", "is_active")


def _bad_request(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)


def _as_utc(value: datetime | None) -> datetime | None:
    # SQLite returns naive datetimes; they are stored in UTC (see schemas.promo_code).
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


def _throttle_key(user: User, client: str) -> tuple[str, str]:
    return (f"user:{user.id}", client)


def compute_discount(promo: PromoCode, subtotal: Decimal) -> Decimal:
    """The discount for ``subtotal``, rounded to cents and never more than the subtotal."""
    if promo.discount_type == DiscountType.PERCENT:
        discount = (subtotal * promo.value / 100).quantize(CENT, rounding=ROUND_HALF_UP)
    else:
        discount = Decimal(promo.value)
    return min(discount, subtotal).quantize(CENT)


def find_applicable(
    db: Session,
    user: User,
    code: str,
    subtotal: Decimal,
    *,
    client: str = "",
    now: datetime | None = None,
) -> PromoCode:
    """The promo code if ``user`` may use it for an order of ``subtotal``, else 400/404/429."""
    key = _throttle_key(user, client)
    promo_code_throttle.check(key)

    normalized = normalize_code(code)
    promo = db.scalar(select(PromoCode).where(PromoCode.code == normalized))
    if promo is None or not promo.is_active:
        promo_code_throttle.failure(key)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)

    now = now or datetime.now(UTC)
    valid_from, valid_until = _as_utc(promo.valid_from), _as_utc(promo.valid_until)
    if valid_from is not None and now < valid_from:
        raise _bad_request(NOT_STARTED)
    if valid_until is not None and now >= valid_until:
        raise _bad_request(EXPIRED)
    if promo.max_uses is not None and promo.used_count >= promo.max_uses:
        raise _bad_request(USAGE_LIMIT)
    already_used = db.scalar(
        select(
            exists().where(
                Order.user_id == user.id,
                Order.promo_code == promo.code,
                Order.status != OrderStatus.CANCELLED,
            )
        )
    )
    if already_used:
        raise _bad_request(ALREADY_USED)
    if subtotal < promo.min_order_total:
        raise _bad_request(BELOW_MINIMUM)
    return promo


def redeem(db: Session, promo: PromoCode) -> None:
    """Count one use, atomically; 400 if a concurrent checkout took the last one."""
    result = db.execute(
        update(PromoCode)
        .where(
            PromoCode.id == promo.id,
            PromoCode.is_active.is_(True),
            (PromoCode.max_uses.is_(None)) | (PromoCode.used_count < PromoCode.max_uses),
        )
        .values(used_count=PromoCode.used_count + 1)
        .execution_options(synchronize_session=False)
    )
    if cast(CursorResult[Any], result).rowcount != 1:
        raise _bad_request(USAGE_LIMIT)


def release(db: Session, code: str) -> None:
    """Give one use back (the order placed with ``code`` was cancelled)."""
    db.execute(
        update(PromoCode)
        .where(PromoCode.code == code, PromoCode.used_count > 0)
        .values(used_count=PromoCode.used_count - 1)
        .execution_options(synchronize_session=False)
    )


def quote(
    db: Session, user: User, code: str, subtotal: Decimal, *, client: str = ""
) -> PromoCodeQuote:
    promo = find_applicable(db, user, code, subtotal, client=client)
    discount = compute_discount(promo, subtotal)
    return PromoCodeQuote(
        code=promo.code,
        description=promo.description,
        discount_type=promo.discount_type,
        value=promo.value,
        discount_amount=discount,
        subtotal=subtotal,
        total=subtotal - discount,
    )


# ---------- admin CRUD ----------


def list_promo_codes(db: Session, *, limit: int, offset: int) -> tuple[list[PromoCode], int]:
    total = db.scalar(select(func.count()).select_from(PromoCode)) or 0
    promos = db.scalars(
        select(PromoCode)
        .order_by(PromoCode.created_at.desc(), PromoCode.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return list(promos), total


def get_promo_code(db: Session, promo_id: int) -> PromoCode:
    promo = db.get(PromoCode, promo_id)
    if promo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)
    return promo


def _duplicate() -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Promo code already exists")


def create_promo_code(db: Session, data: PromoCodeCreate) -> PromoCode:
    if db.scalar(select(exists().where(PromoCode.code == data.code))):
        raise _duplicate()
    promo = PromoCode(**data.model_dump())
    db.add(promo)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _duplicate() from None
    db.refresh(promo)
    return promo


def update_promo_code(db: Session, promo: PromoCode, data: PromoCodeUpdate) -> PromoCode:
    changes = data.model_dump(exclude_unset=True)
    null_fields = [name for name in _REQUIRED_FIELDS if name in changes and changes[name] is None]
    if null_fields:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Field(s) cannot be null: {', '.join(null_fields)}",
        )
    merged = {
        name: changes.get(name, getattr(promo, name))
        for name in ("discount_type", "value", "valid_from", "valid_until")
    }
    try:
        check_promo_rules(
            merged["discount_type"],
            merged["value"],
            _as_utc(merged["valid_from"]),
            _as_utc(merged["valid_until"]),
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from None
    for name, value in changes.items():
        setattr(promo, name, value)
    db.commit()
    db.refresh(promo)
    return promo


def delete_promo_code(db: Session, promo: PromoCode) -> None:
    """Delete a code that no order has ever used (otherwise 409: deactivate it instead)."""
    used = promo.used_count > 0 or db.scalar(select(exists().where(Order.promo_code == promo.code)))
    if used:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Promo code has already been used: deactivate it instead of deleting",
        )
    db.delete(promo)
    db.commit()
