import enum
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, Enum, Integer, Numeric, String, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin, UpdatedAtMixin

PROMO_CODE_MAX_LENGTH = 32
MAX_PERCENT_DISCOUNT = 90


class DiscountType(enum.StrEnum):
    PERCENT = "percent"  # value = percentage of the order subtotal (1-90)
    FIXED = "fixed"  # value = amount subtracted from the subtotal


class PromoCode(TimestampMixin, UpdatedAtMixin, Base):
    """A discount code entered at checkout (demo: fictional discounts on fictional goods).

    ``used_count`` counts non-cancelled orders placed with the code. It is only ever changed with
    conditional ``UPDATE`` statements (checkout: ``used_count < max_uses``; cancellation:
    ``used_count > 0``), so concurrent checkouts cannot exceed ``max_uses``.
    """

    __tablename__ = "promo_codes"
    __table_args__ = (
        CheckConstraint("value > 0", name="value_positive"),
        CheckConstraint(
            f"discount_type <> 'percent' OR value <= {MAX_PERCENT_DISCOUNT}", name="percent_range"
        ),
        CheckConstraint("min_order_total >= 0", name="min_order_total_non_negative"),
        CheckConstraint("max_uses IS NULL OR max_uses > 0", name="max_uses_positive"),
        CheckConstraint("used_count >= 0", name="used_count_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Stored upper-case (A-Z, 0-9, "_", "-"); customers may type it in any case.
    code: Mapped[str] = mapped_column(
        String(PROMO_CODE_MAX_LENGTH), unique=True, index=True, nullable=False
    )
    description: Mapped[str | None] = mapped_column(String(255))
    discount_type: Mapped[DiscountType] = mapped_column(
        Enum(
            DiscountType,
            name="discount_type",
            native_enum=False,
            length=10,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
    )
    value: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    min_order_total: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), default=Decimal("0.00"), server_default="0", nullable=False
    )
    max_uses: Mapped[int | None] = mapped_column(Integer)  # NULL = unlimited
    used_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    valid_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    valid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true(), nullable=False
    )
