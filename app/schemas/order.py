from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, computed_field

from app.models.order import OrderStatus
from app.schemas.common import InputModel


class OrderCreate(InputModel):
    """Checkout: creates an order from the current user's cart."""

    shipping_address: str = Field(min_length=5, max_length=1000)
    contact_phone: str | None = Field(default=None, max_length=32)
    comment: str | None = Field(default=None, max_length=2000)


class OrderStatusUpdate(InputModel):
    status: OrderStatus


class OrderItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    product_id: int | None
    product_name: str
    unit_price: Decimal
    quantity: int

    @computed_field  # type: ignore[prop-decorator]
    @property
    def subtotal(self) -> Decimal:
        return self.unit_price * self.quantity


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    status: OrderStatus
    total_amount: Decimal
    shipping_address: str
    contact_phone: str | None
    comment: str | None
    items: list[OrderItemRead]
    created_at: datetime
    updated_at: datetime
