from datetime import datetime
from decimal import Decimal
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.category import CategoryShort
from app.schemas.common import MAX_INT32, SLUG_PATTERN, InputModel


class ProductSort(StrEnum):
    NEWEST = "newest"
    PRICE_ASC = "price_asc"
    PRICE_DESC = "price_desc"
    NAME = "name"


class ProductBase(InputModel):
    name: str = Field(min_length=1, max_length=200)
    slug: str = Field(min_length=1, max_length=220, pattern=SLUG_PATTERN)
    description: str | None = None
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    stock: int = Field(default=0, ge=0, le=MAX_INT32)
    is_active: bool = True
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int | None = Field(default=None, ge=1, le=MAX_INT32)


class ProductCreate(ProductBase):
    pass


class ProductUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, min_length=1, max_length=220, pattern=SLUG_PATTERN)
    description: str | None = None
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    stock: int | None = Field(default=None, ge=0, le=MAX_INT32)
    is_active: bool | None = None
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int | None = Field(default=None, ge=1, le=MAX_INT32)


class ProductShort(BaseModel):
    """Compact product representation embedded in cart responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    price: Decimal
    stock: int
    is_active: bool
    image_url: str | None


class ProductRead(ProductBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: CategoryShort | None = None
    created_at: datetime
    updated_at: datetime
