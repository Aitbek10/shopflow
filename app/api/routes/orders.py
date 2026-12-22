from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Query, status

from app.api.deps import AdminUser, ClientAddress, CurrentUser, DbSession
from app.api.params import IdPath, IdQuery, Limit, Offset
from app.core.config import settings
from app.models.order import Order, OrderStatus
from app.schemas.common import Page
from app.schemas.order import OrderCreate, OrderRead, OrderStatusUpdate
from app.services import notifications
from app.services import orders as order_service

router = APIRouter(prefix="/orders", tags=["orders"])

StatusFilter = Annotated[OrderStatus | None, Query(alias="status")]


def _page(orders: list[Order], total: int, limit: int, offset: int) -> Page[OrderRead]:
    return Page[OrderRead](
        items=[OrderRead.model_validate(order) for order in orders],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_order(
    data: OrderCreate,
    db: DbSession,
    current_user: CurrentUser,
    client: ClientAddress,
    background_tasks: BackgroundTasks,
) -> OrderRead:
    """Checkout: create a pending order from the current user's cart and empty the cart.

    409 if a product is unavailable or out of stock, if the user already has the maximum number
    of unpaid (pending) orders, or if the total is too large. Pending orders that stay unpaid
    longer than PENDING_ORDER_TTL_MINUTES are cancelled automatically.

    Optional `promo_code`: the discount is applied (`subtotal`, `discount_amount`,
    `total_amount`); invalid codes give the same 400/404 answers as
    `POST /cart/promo-code/check`. Cancelling the order gives the use of the code back.

    With TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID set, a Telegram message about the new order
    (number, total, item count; no personal data) is sent after the response.
    """
    order = order_service.checkout(db, current_user, data, client=client)
    created = OrderRead.model_validate(order)
    if settings.telegram_enabled:
        # The order is committed; the message goes out after the response has been sent.
        background_tasks.add_task(
            notifications.notify_new_order, notifications.OrderNotice.from_order(order)
        )
        # FastAPI closes the session only after the background tasks: give the database
        # connection back now, so a slow Telegram never holds one (and an open transaction).
        db.close()
    return created


@router.get("")
def list_my_orders(
    db: DbSession,
    current_user: CurrentUser,
    status_filter: StatusFilter = None,
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[OrderRead]:
    """The current user's orders, newest first."""
    orders, total = order_service.list_orders(
        db, user_id=current_user.id, order_status=status_filter, limit=limit, offset=offset
    )
    return _page(orders, total, limit, offset)


# NOTE: must stay above /{order_id}.
@router.get("/all")
def list_all_orders(
    db: DbSession,
    _admin: AdminUser,
    status_filter: StatusFilter = None,
    user_id: IdQuery = None,
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[OrderRead]:
    """All orders (admin), newest first, optionally filtered by status and user."""
    orders, total = order_service.list_orders(
        db, user_id=user_id, order_status=status_filter, limit=limit, offset=offset
    )
    return _page(orders, total, limit, offset)


@router.get("/{order_id}")
def read_order(order_id: IdPath, db: DbSession, current_user: CurrentUser) -> OrderRead:
    order = order_service.get_order(db, order_id, current_user)
    return OrderRead.model_validate(order)


@router.post("/{order_id}/cancel")
def cancel_order(order_id: IdPath, db: DbSession, current_user: CurrentUser) -> OrderRead:
    """Cancel a pending order (owner or admin); its items are returned to stock."""
    order = order_service.get_order(db, order_id, current_user)
    return OrderRead.model_validate(order_service.cancel_order(db, order))


@router.patch("/{order_id}/status")
def update_order_status(
    order_id: IdPath, data: OrderStatusUpdate, db: DbSession, admin: AdminUser
) -> OrderRead:
    """Move an order along the status workflow (admin). Cancelling returns items to stock."""
    order = order_service.get_order(db, order_id, admin)
    return OrderRead.model_validate(order_service.change_status(db, order, data.status))
