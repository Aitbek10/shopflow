from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.category import CategoryShort
from app.schemas.common import MAX_INT32, SLUG_PATTERN, InputModel


class ProductSort(StrEnum):
    NEWEST = "newest"
    PRICE_ASC = "price_asc"
    PRICE_DESC = "price_desc"
    NAME = "name"
    RATING = "rating"  # best rated first, products without reviews last


def validate_image_url(value: str | None) -> str | None:
    """Accept an https:// URL or a same-origin absolute path ("/images/...").

    Everything else is rejected: javascript:/data: URLs, protocol-relative "//host" URLs (and
    "/\\host", which browsers treat the same way), plain http (blocked by the storefront's CSP)
    and anything with whitespace or control characters.
    """
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if any(ch.isspace() or ord(ch) < 0x20 or ord(ch) == 0x7F or ch == "\\" for ch in value):
        raise ValueError("image_url must not contain whitespace, control characters or '\\'")
    if value.startswith("/"):
        if value.startswith("//"):
            raise ValueError("image_url must not be a protocol-relative URL (//host/...)")
        return value
    parts = urlsplit(value)
    if parts.scheme.lower() != "https" or not parts.hostname:
        raise ValueError("image_url must be an https:// URL or a path starting with /")
    return value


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
    # Validated on input only: ProductRead must keep serializing whatever is already stored.
    _check_image_url = field_validator("image_url")(validate_image_url)


class ProductUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, min_length=1, max_length=220, pattern=SLUG_PATTERN)
    description: str | None = None
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    stock: int | None = Field(default=None, ge=0, le=MAX_INT32)
    is_active: bool | None = None
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int | None = Field(default=None, ge=1, le=MAX_INT32)

    _check_image_url = field_validator("image_url")(validate_image_url)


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
    rating_avg: Decimal | None = None
    reviews_count: int = 0


class ProductRead(ProductBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: CategoryShort | None = None
    rating_avg: Decimal | None = None
    reviews_count: int = 0
    created_at: datetime
    updated_at: datetime
