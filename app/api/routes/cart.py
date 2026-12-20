from fastapi import APIRouter, HTTPException, status

from app.api.deps import ClientAddress, CurrentUser, DbSession
from app.api.params import IdPath
from app.schemas.cart import CartItemAdd, CartItemUpdate, CartRead
from app.schemas.promo_code import PromoCodeCheck, PromoCodeQuote
from app.services import cart as cart_service
from app.services import promo_codes as promo_service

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


@router.post("/promo-code/check")
def check_promo_code(
    data: PromoCodeCheck, db: DbSession, current_user: CurrentUser, client: ClientAddress
) -> PromoCodeQuote:
    """What a promo code would do to the current cart (nothing is reserved yet).

    404 `Promo code not found` (also for deactivated codes); 400 with the reason otherwise:
    not active yet, expired, usage limit reached, already used by you, cart below the minimum,
    or the cart is empty. Repeated unknown codes are throttled (429 + Retry-After).
    """
    cart = cart_service.get_cart(db, current_user)
    if not cart.items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cart is empty")
    return promo_service.quote(db, current_user, data.code, cart.total_amount, client=client)
