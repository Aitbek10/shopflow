import unicodedata
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from typing import Annotated, Any
from urllib.parse import urlsplit

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SerializerFunctionWrapHandler,
    StringConstraints,
    field_validator,
    model_serializer,
)

from app.schemas.category import CategoryShort
from app.schemas.common import MAX_INT32, SLUG_PATTERN, InputModel, blank_to_none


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


MAX_SPECS = 30
SPEC_NAME_MAX_LENGTH = 60
SPEC_VALUE_MAX_LENGTH = 200

SpecName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=SPEC_NAME_MAX_LENGTH)
]
SpecValue = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=SPEC_VALUE_MAX_LENGTH)
]


class SpecTranslation(BaseModel):
    """The English texts of a row. They are left out, not null, where there is no translation:
    most rows of a shop without an English version would consist of nulls otherwise."""

    name_en: str | None = Field(default=None, max_length=SPEC_NAME_MAX_LENGTH)
    value_en: str | None = Field(default=None, max_length=SPEC_VALUE_MAX_LENGTH)

    @model_serializer(mode="wrap")
    def _without_nulls(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        return {key: value for key, value in handler(self).items() if value is not None}


class ProductSpec(SpecTranslation, InputModel):
    """One row of the comparison table, e.g. {"name": "Вес", "value": "189 г"}, optionally with
    "name_en" / "value_en"."""

    name: SpecName
    value: SpecValue

    _clean_translations = field_validator("name_en", "value_en")(blank_to_none)


def _spec_key(name: str) -> str:
    """Names that look the same are the same: case, runs of spaces and the Unicode form
    ("й" as one character or as "и" + breve) do not matter."""
    return " ".join(unicodedata.normalize("NFKC", name).split()).casefold()


def validate_specs(value: list[ProductSpec] | None) -> list[ProductSpec] | None:
    """Specification names must be unique, ignoring case (the order is kept as given)."""
    if value is None:
        return None
    seen: set[str] = set()
    for spec in value:
        key = _spec_key(spec.name)
        if key in seen:
            raise ValueError(f"Duplicate specification name: {spec.name}")
        seen.add(key)
    return value


class ProductSpecRead(SpecTranslation):
    name: str
    value: str


class ProductBase(InputModel):
    name: str = Field(min_length=1, max_length=200)
    slug: str = Field(min_length=1, max_length=220, pattern=SLUG_PATTERN)
    description: str | None = None
    # English texts of the storefront; null: the main ones are shown.
    name_en: str | None = Field(default=None, max_length=200)
    description_en: str | None = None
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    stock: int = Field(default=0, ge=0, le=MAX_INT32)
    is_active: bool = True
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int | None = Field(default=None, ge=1, le=MAX_INT32)


class ProductCreate(ProductBase):
    specs: list[ProductSpec] = Field(default_factory=list, max_length=MAX_SPECS)

    # Validated on input only: ProductRead must keep serializing whatever is already stored.
    _clean_translations = field_validator("name_en", "description_en")(blank_to_none)
    _check_image_url = field_validator("image_url")(validate_image_url)
    _check_specs = field_validator("specs")(validate_specs)


class ProductUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, min_length=1, max_length=220, pattern=SLUG_PATTERN)
    description: str | None = None
    name_en: str | None = Field(default=None, max_length=200)
    description_en: str | None = None
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    stock: int | None = Field(default=None, ge=0, le=MAX_INT32)
    is_active: bool | None = None
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int | None = Field(default=None, ge=1, le=MAX_INT32)
    # Replaces the whole list; send [] to remove every specification (null is rejected).
    specs: list[ProductSpec] | None = Field(default=None, max_length=MAX_SPECS)

    _clean_translations = field_validator("name_en", "description_en")(blank_to_none)
    _check_image_url = field_validator("image_url")(validate_image_url)
    _check_specs = field_validator("specs")(validate_specs)


class ProductShort(BaseModel):
    """Compact product representation embedded in cart responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    name_en: str | None = None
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
    specs: list[ProductSpecRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class ProductSuggestion(BaseModel):
    """A product in the search-as-you-type dropdown."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    name_en: str | None = None
    slug: str
    price: Decimal
    image_url: str | None
    category: CategoryShort | None = None


class SearchSuggestions(BaseModel):
    products: list[ProductSuggestion]
    categories: list[CategoryShort]
    # The corrected query ("Возможно, вы искали: ...") when the results come from the keyboard
    # layout conversion or from typo-tolerant matching; null for ordinary matches.
    did_you_mean: str | None = None
