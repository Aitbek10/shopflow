"""Orders: checkout from the cart and the order status lifecycle.

Stock is never read-modified-written in Python. Every change is a single conditional ``UPDATE``,
so concurrent checkouts cannot oversell and concurrent cancellations cannot restore stock twice.

Lock order (PostgreSQL): checkout locks the user row, then the products in the cart in
``product_id`` order, then the cart rows. Deleting a product also locks the product row before
its cart rows (ON DELETE CASCADE), and cancellations touch products in ``product_id`` order, so
the lock order is the same everywhere and these operations cannot deadlock each other. A promo
code row is always locked last (checkout redeems it after the products, cancellation gives the
use back after restoring stock).

Unpaid (``pending``) orders hold stock. To stop a single account from hoarding it, a user may
have at most ``MAX_PENDING_ORDERS_PER_USER`` pending orders, and pending orders older than
``PENDING_ORDER_TTL_MINUTES`` are cancelled automatically (their stock is returned).
"""

import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from operator import attrgetter
from typing import Any, cast

from fastapi import HTTPException, status
from sqlalchemy import ColumnElement, CursorResult, Update, case, delete, func, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    ORDER_STATUS_TRANSITIONS,
    CartItem,
    Order,
    OrderItem,
    OrderStatus,
    Product,
    User,
)
from app.models.order import MAX_ORDER_TOTAL
from app.schemas.common import MAX_INT32
from app.schemas.order import OrderCreate
from app.services import promo_codes as promo_service

logger = logging.getLogger("app.services.orders")

# How many expired orders one expiry pass cancels at most (the next pass continues).
EXPIRY_BATCH_SIZE = 100


def _conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _execute_update(db: Session, stmt: Update) -> int:
    """Run a bulk UPDATE and return the number of matched rows.

    The session is not synchronized: the transaction either commits (and callers reload what
    they return) or rolls back, which expires everything anyway.
    """
    result = db.execute(stmt.execution_options(synchronize_session=False))
    return cast(CursorResult[Any], result).rowcount


def _reserve_stock(db: Session, cart_item: CartItem) -> OrderItem:
    """Atomically take the cart item's quantity out of stock and snapshot it as an order item.

    The product row is already locked by checkout, so the name/price snapshot taken here is the
    committed state the stock is taken from.
    """
    product = cart_item.product
    if not product.is_active:
        raise _conflict(f"Product '{product.name}' is no longer available")

    reserved = _execute_update(
        db,
        update(Product)
        .where(
            Product.id == product.id,
            Product.is_active.is_(True),
            Product.stock >= cart_item.quantity,
        )
        .values(stock=Product.stock - cart_item.quantity),
    )
    if reserved != 1:
        raise _conflict(f"Not enough stock for product '{product.name}'")

    return OrderItem(
        product_id=product.id,
        product_name=product.name,
        product_name_en=product.name_en,
        unit_price=product.price,
        quantity=cart_item.quantity,
    )


def _restore_stock(db: Session, order: Order) -> None:
    """Return the order's items to stock (items whose product was deleted are skipped)."""
    items = sorted(
        (item for item in order.items if item.product_id is not None),
        key=attrgetter("product_id"),
    )
    for item in items:
        # Clamped to the column's maximum: an INTEGER overflow would make the order impossible
        # to cancel.
        restored = case(
            (Product.stock > MAX_INT32 - item.quantity, MAX_INT32),
            else_=Product.stock + item.quantity,
        )
        _execute_update(
            db,
            update(Product).where(Product.id == item.product_id).values(stock=restored),
        )


def _check_pending_limit(db: Session, user: User) -> None:
    limit = settings.MAX_PENDING_ORDERS_PER_USER
    if limit <= 0:
        return
    pending = db.scalar(
        select(func.count())
        .select_from(Order)
        .where(Order.user_id == user.id, Order.status == OrderStatus.PENDING)
    )
    if (pending or 0) >= limit:
        raise _conflict(
            f"You already have {limit} unpaid order(s): pay or cancel them before ordering again"
        )


def checkout(db: Session, user: User, data: OrderCreate, *, client: str = "") -> Order:
    """Turn the user's cart into a pending order in a single transaction.

    With ``data.promo_code`` the discount is applied and one use of the code is counted (see
    app.services.promo_codes); ``client`` is the caller's address for the code-guessing throttle.
    """
    # Free the stock held by abandoned orders first (this commits on its own).
    expire_stale_orders(db)

    try:
        # Serializes this user's checkouts, so the pending-orders limit cannot be raced.
        # FOR NO KEY UPDATE: does not block inserts that reference the user (cart, orders).
        db.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
        _check_pending_limit(db, user)

        # Lock the products first, in id order (the same order as product deletion and stock
        # restoration), then the cart rows. FOR NO KEY UPDATE does not block other users' cart
        # inserts (their foreign-key check only takes FOR KEY SHARE).
        product_ids = db.scalars(
            select(Product.id)
            .where(Product.id.in_(select(CartItem.product_id).where(CartItem.user_id == user.id)))
            .order_by(Product.id)
            .with_for_update(key_share=True)
        ).all()
        # Rows added to the cart while we waited for the locks (for products not locked above)
        # are neither ordered nor deleted: they simply stay in the cart.
        cart_items = (
            db.scalars(
                select(CartItem)
                .where(CartItem.user_id == user.id, CartItem.product_id.in_(product_ids))
                .order_by(CartItem.product_id)
                .with_for_update(of=CartItem)
                # The products are locked now: reload their price/name, never use stale copies.
                .execution_options(populate_existing=True)
            ).all()
            if product_ids
            else []
        )
        if not cart_items:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cart is empty")

        order_items = [_reserve_stock(db, cart_item) for cart_item in cart_items]
        subtotal = sum((item.unit_price * item.quantity for item in order_items), Decimal("0.00"))
        if subtotal > MAX_ORDER_TOTAL:
            raise _conflict("Order total is too large: split the cart into several orders")

        discount, promo_code = Decimal("0.00"), None
        if data.promo_code is not None:
            # The user row is locked above, so the "one use per customer" check is race-free.
            promo = promo_service.find_applicable(
                db, user, data.promo_code, subtotal, client=client
            )
            discount = promo_service.compute_discount(promo, subtotal)
            promo_code = promo.code
            promo_service.redeem(db, promo)

        order = Order(
            user_id=user.id,
            status=OrderStatus.PENDING,
            subtotal=subtotal,
            discount_amount=discount,
            promo_code=promo_code,
            total_amount=max(subtotal - discount, Decimal("0.00")),
            shipping_address=data.shipping_address,
            contact_phone=data.contact_phone,
            comment=data.comment,
            items=order_items,
        )
        db.add(order)
        # Only the rows that became order items: an item added concurrently stays in the cart.
        db.execute(delete(CartItem).where(CartItem.id.in_([item.id for item in cart_items])))
        db.commit()
    except Exception:
        # Undo any stock already reserved: stock and cart stay exactly as they were.
        db.rollback()
        raise

    db.refresh(order)
    return order


def list_orders(
    db: Session,
    *,
    limit: int,
    offset: int,
    user_id: int | None = None,
    order_status: OrderStatus | None = None,
) -> tuple[list[Order], int]:
    """Orders newest first, optionally filtered by owner and status."""
    filters: list[ColumnElement[bool]] = []
    if user_id is not None:
        filters.append(Order.user_id == user_id)
    if order_status is not None:
        filters.append(Order.status == order_status)

    total = db.scalar(select(func.count()).select_from(Order).where(*filters)) or 0
    orders = db.scalars(
        select(Order)
        .where(*filters)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return list(orders), total


def get_order(db: Session, order_id: int, user: User) -> Order:
    """Fetch an order visible to ``user``: their own, or any order for an admin.

    Other users' orders are reported as missing so their existence is not revealed.
    """
    order = db.get(Order, order_id)
    if order is None or (order.user_id != user.id and not user.is_admin):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return order


def _set_status(db: Session, order: Order, new_status: OrderStatus) -> Order:
    try:
        # Compare-and-set on the status the transition was validated against: if a concurrent
        # request changed it in the meantime, nothing is updated (and no stock is restored).
        updated = _execute_update(
            db,
            update(Order)
            .where(Order.id == order.id, Order.status == order.status)
            .values(status=new_status),
        )
        if updated != 1:
            raise _conflict("Order status was changed concurrently, please retry")
        if new_status == OrderStatus.CANCELLED:
            _restore_stock(db, order)
            if order.promo_code is not None:
                promo_service.release(db, order.promo_code)
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(order)
    return order


def cancel_order(db: Session, order: Order) -> Order:
    """Customer-initiated cancellation: allowed only while the order is still pending."""
    if order.status != OrderStatus.PENDING:
        raise _conflict(f"Only pending orders can be cancelled (current status: {order.status})")
    return _set_status(db, order, OrderStatus.CANCELLED)


def change_status(db: Session, order: Order, new_status: OrderStatus) -> Order:
    """Admin workflow transition; moving to ``cancelled`` returns the items to stock."""
    if new_status not in ORDER_STATUS_TRANSITIONS[order.status]:
        raise _conflict(f"Cannot change status from {order.status} to {new_status}")
    return _set_status(db, order, new_status)


# ---------- expiry of unpaid orders ----------


def expire_stale_orders(db: Session, *, now: datetime | None = None) -> int:
    """Cancel pending orders older than ``PENDING_ORDER_TTL_MINUTES`` and return their stock.

    Safe to run concurrently (several workers, checkouts): each cancellation is the same
    compare-and-set as a manual cancel, so an order is cancelled - and restocked - only once.
    Returns the number of orders cancelled by this call.
    """
    ttl = settings.PENDING_ORDER_TTL_MINUTES
    if ttl <= 0:
        return 0
    cutoff = (now or datetime.now(UTC)) - timedelta(minutes=ttl)
    stale_ids = db.scalars(
        select(Order.id)
        .where(Order.status == OrderStatus.PENDING, Order.created_at < cutoff)
        .order_by(Order.id)
        .limit(EXPIRY_BATCH_SIZE)
    ).all()

    cancelled = 0
    for order_id in stale_ids:
        # Every cancellation commits on its own; reload the order so its status is current.
        order = db.get(Order, order_id, populate_existing=True)
        if order is None or order.status != OrderStatus.PENDING:
            continue
        try:
            _set_status(db, order, OrderStatus.CANCELLED)
        except HTTPException:
            continue  # paid or cancelled concurrently: nothing to do
        cancelled += 1
    if cancelled:
        logger.info("Cancelled %d unpaid order(s) older than %d minute(s)", cancelled, ttl)
    return cancelled


def run_expiry_once(session_factory: Callable[[], Session]) -> int:
    """One expiry pass with its own session; errors are logged, never raised."""
    try:
        with session_factory() as db:
            return expire_stale_orders(db)
    except Exception:
        logger.exception("Expiring unpaid orders failed")
        return 0
