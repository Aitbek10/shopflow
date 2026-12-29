from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class DailySales(BaseModel):
    date: date
    orders: int  # non-cancelled orders created that day
    revenue: Decimal  # paid / shipped / delivered orders, after discounts


class SalesTotals(BaseModel):
    orders: int
    revenue: Decimal
    average_order: Decimal  # revenue / number of paid-or-later orders
    cancelled: int


class TopProduct(BaseModel):
    product_id: int | None  # null if the product was deleted since
    name: str
    name_en: str | None = None
    quantity: int
    revenue: Decimal  # sum of item prices (before order-level discounts)


class SalesStats(BaseModel):
    from_: date = Field(alias="from")
    to: date
    days: list[DailySales]
    totals: SalesTotals
    by_status: dict[str, int]
    top_products: list[TopProduct]

    model_config = ConfigDict(populate_by_name=True)
