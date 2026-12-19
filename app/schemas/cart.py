from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, computed_field

from app.schemas.common import DbId, InputModel
from app.schemas.product import ProductShort

MAX_QUANTITY_PER_ITEM = 100


class CartItemAdd(InputModel):
    product_id: DbId
    quantity: int = Field(default=1, ge=1, le=MAX_QUANTITY_PER_ITEM)


class CartItemUpdate(InputModel):
    quantity: int = Field(ge=1, le=MAX_QUANTITY_PER_ITEM)


class CartItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    product_id: int
    quantity: int
    product: ProductShort

    @computed_field  # type: ignore[prop-decorator]
    @property
    def subtotal(self) -> Decimal:
        return self.product.price * self.quantity


class CartRead(BaseModel):
    items: list[CartItemRead]

    @computed_field  # type: ignore[prop-decorator]
    @property
    def total_quantity(self) -> int:
        return sum(item.quantity for item in self.items)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def total_amount(self) -> Decimal:
        return sum((item.subtotal for item in self.items), Decimal("0.00"))
