from fastapi import APIRouter, status

from app.api.deps import CurrentUser, DbSession
from app.api.params import IdPath
from app.schemas.cart import CartItemAdd, CartItemUpdate, CartRead
from app.services import cart as cart_service

router = APIRouter(prefix="/cart", tags=["cart"])


@router.get("")
def read_cart(db: DbSession, current_user: CurrentUser) -> CartRead:
    return cart_service.get_cart(db, current_user)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def clear_cart(db: DbSession, current_user: CurrentUser) -> None:
    cart_service.clear_cart(db, current_user)


@router.post("/items")
def add_cart_item(data: CartItemAdd, db: DbSession, current_user: CurrentUser) -> CartRead:
    """Add a product to the cart. Adding a product that is already there sums the quantities."""
    return cart_service.add_item(db, current_user, data)


@router.patch("/items/{product_id}")
def update_cart_item(
    product_id: IdPath, data: CartItemUpdate, db: DbSession, current_user: CurrentUser
) -> CartRead:
    return cart_service.update_item(db, current_user, product_id, data)


@router.delete("/items/{product_id}")
def remove_cart_item(product_id: IdPath, db: DbSession, current_user: CurrentUser) -> CartRead:
    return cart_service.remove_item(db, current_user, product_id)
