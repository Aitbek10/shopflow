from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import (
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models.promo_code import MAX_PERCENT_DISCOUNT, PROMO_CODE_MAX_LENGTH, DiscountType
from app.schemas.common import MAX_INT32, InputModel

PROMO_CODE_PATTERN = rf"^[A-Z0-9_-]{{3,{PROMO_CODE_MAX_LENGTH}}}$"
# Money amounts: NUMERIC(10, 2) for the value, NUMERIC(14, 2) for the minimum order total.
MAX_DISCOUNT_VALUE = Decimal("99999999.99")
MAX_MIN_ORDER_TOTAL = Decimal("999999999999.99")


def normalize_code(value: object) -> object:
    """Codes are case-insensitive: they are stored and compared upper-case."""
    return value.strip().upper() if isinstance(value, str) else value


PromoCodeStr = Annotated[
    str,
    BeforeValidator(normalize_code),
    Field(pattern=PROMO_CODE_PATTERN, description="3-32 characters: A-Z, 0-9, '_' and '-'"),
]


def _to_utc(value: datetime | None) -> datetime | None:
    # SQLite stores datetimes without the offset: always store UTC so comparisons are correct.
    return value.astimezone(UTC) if value is not None else None


def check_promo_rules(
    discount_type: DiscountType | None,
    value: Decimal | None,
    valid_from: datetime | None,
    valid_until: datetime | None,
) -> None:
    """Rules that involve several fields (also re-checked after a partial update)."""
    if (
        discount_type == DiscountType.PERCENT
        and value is not None
        and not (1 <= value <= MAX_PERCENT_DISCOUNT)
    ):
        raise ValueError(f"Percent discount must be between 1 and {MAX_PERCENT_DISCOUNT}")
    if valid_from is not None and valid_until is not None and valid_from >= valid_until:
        raise ValueError("valid_from must be earlier than valid_until")


class PromoCodeCreate(InputModel):
    code: PromoCodeStr
    description: str | None = Field(default=None, max_length=255)
    discount_type: DiscountType
    value: Decimal = Field(gt=0, le=MAX_DISCOUNT_VALUE, max_digits=10, decimal_places=2)
    min_order_total: Decimal = Field(
        default=Decimal("0.00"), ge=0, le=MAX_MIN_ORDER_TOTAL, max_digits=14, decimal_places=2
    )
    max_uses: int | None = Field(default=None, ge=1, le=MAX_INT32)
    valid_from: AwareDatetime | None = None
    valid_until: AwareDatetime | None = None
    is_active: bool = True

    _utc = field_validator("valid_from", "valid_until")(_to_utc)

    @model_validator(mode="after")
    def _check_rules(self) -> "PromoCodeCreate":
        check_promo_rules(self.discount_type, self.value, self.valid_from, self.valid_until)
        return self


class PromoCodeUpdate(InputModel):
    """Partial update. The code itself cannot be renamed: orders keep it as a snapshot."""

    description: str | None = Field(default=None, max_length=255)
    discount_type: DiscountType | None = None
    value: Decimal | None = Field(
        default=None, gt=0, le=MAX_DISCOUNT_VALUE, max_digits=10, decimal_places=2
    )
    min_order_total: Decimal | None = Field(
        default=None, ge=0, le=MAX_MIN_ORDER_TOTAL, max_digits=14, decimal_places=2
    )
    max_uses: int | None = Field(default=None, ge=1, le=MAX_INT32)
    valid_from: AwareDatetime | None = None
    valid_until: AwareDatetime | None = None
    is_active: bool | None = None

    _utc = field_validator("valid_from", "valid_until")(_to_utc)


class PromoCodeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    description: str | None
    discount_type: DiscountType
    value: Decimal
    min_order_total: Decimal
    max_uses: int | None
    used_count: int
    valid_from: datetime | None
    valid_until: datetime | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PromoCodeCheck(InputModel):
    code: str = Field(min_length=1, max_length=64)


class PromoCodeQuote(BaseModel):
    """What the code would do to the current cart."""

    code: str
    description: str | None
    discount_type: DiscountType
    value: Decimal
    discount_amount: Decimal
    subtotal: Decimal
    total: Decimal
