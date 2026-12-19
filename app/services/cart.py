"""Shopping cart business logic.

Every mutating operation commits and returns the fresh cart, so routers stay one-liners.

Changes to an existing cart row lock it first (``SELECT ... FOR UPDATE`` on PostgreSQL), so
concurrent requests for the same row are serialized: "add to cart" increments are never lost,
and a row that a concurrent checkout turned into an order is reported as missing (404).
"""

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from app.models import CartItem, Product, User
from app.schemas.cart import (
    MAX_QUANTITY_PER_ITEM,
    CartItemAdd,
    CartItemRead,
    CartItemUpdate,
    CartRead,
)


def get_cart(db: Session, user: User) -> CartRead:
    items = db.scalars(
        select(CartItem).where(CartItem.user_id == user.id).order_by(CartItem.id)
    ).all()
    return CartRead(items=[CartItemRead.model_validate(item) for item in items])


def _find_item(db: Session, user: User, product_id: int) -> CartItem | None:
    """The user's cart row for the product, locked until commit (no-op on SQLite)."""
    return db.scalar(
        select(CartItem)
        .where(CartItem.user_id == user.id, CartItem.product_id == product_id)
        # OF cart_items: the eagerly loaded product/category come from outer joins, which
        # PostgreSQL cannot lock. populate_existing: re-read the row after waiting for the lock.
        .with_for_update(of=CartItem)
        .execution_options(populate_existing=True)
    )


def _commit(db: Session) -> None:
    """Commit, turning a concurrent modification of the same cart into 409."""
    try:
        db.commit()
    except (IntegrityError, StaleDataError):
        # IntegrityError: a concurrent request inserted the same product first (unique
        # user+product). StaleDataError: the row was deleted concurrently (checkout, product
        # deletion) between reading and updating it.
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cart was modified concurrently, please retry",
        ) from None


def _get_item_or_404(db: Session, user: User, product_id: int) -> CartItem:
    item = _find_item(db, user, product_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not in cart")
    return item


def _check_quantity(product: Product, quantity: int) -> None:
    if quantity > MAX_QUANTITY_PER_ITEM:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Quantity per item cannot exceed {MAX_QUANTITY_PER_ITEM}",
        )
    if quantity > product.stock:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Not enough stock")


def add_item(db: Session, user: User, data: CartItemAdd) -> CartRead:
    """Put a product into the cart; if it is already there, the quantities add up."""
    # Lock the existing row (if any) first, so the quantity and stock read below are current.
    item = _find_item(db, user, data.product_id)
    product = item.product if item is not None else db.get(Product, data.product_id)
    if product is None or not product.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    quantity = data.quantity + (item.quantity if item is not None else 0)
    _check_quantity(product, quantity)

    if item is None:
        db.add(CartItem(user_id=user.id, product=product, quantity=quantity))
    else:
        item.quantity = quantity
    _commit(db)
    return get_cart(db, user)


def update_item(db: Session, user: User, product_id: int, data: CartItemUpdate) -> CartRead:
    """Set the quantity of a product that is already in the cart."""
    item = _get_item_or_404(db, user, product_id)
    _check_quantity(item.product, data.quantity)
    item.quantity = data.quantity
    _commit(db)
    return get_cart(db, user)


def remove_item(db: Session, user: User, product_id: int) -> CartRead:
    item = _get_item_or_404(db, user, product_id)
    db.delete(item)
    _commit(db)
    return get_cart(db, user)


def clear_cart(db: Session, user: User) -> None:
    db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    db.commit()
