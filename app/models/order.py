import enum
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, Enum, ForeignKey, Index, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UpdatedAtMixin

if TYPE_CHECKING:
    from app.models.user import User


# orders.total_amount is NUMERIC(14, 2): checkout rejects totals that do not fit.
ORDER_TOTAL_PRECISION = 14
MAX_ORDER_TOTAL = Decimal(10 ** (ORDER_TOTAL_PRECISION - 2)) - Decimal("0.01")


class OrderStatus(enum.StrEnum):
    PENDING = "pending"
    PAID = "paid"
    SHIPPED = "shipped"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


# Allowed status transitions (admin workflow). Cancelling returns items to stock.
ORDER_STATUS_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.PENDING: {OrderStatus.PAID, OrderStatus.CANCELLED},
    OrderStatus.PAID: {OrderStatus.SHIPPED, OrderStatus.CANCELLED},
    OrderStatus.SHIPPED: {OrderStatus.DELIVERED},
    OrderStatus.DELIVERED: set(),
    OrderStatus.CANCELLED: set(),
}


def _subtotal_default(context: Any) -> Any:
    # An order created without an explicit subtotal has no discount: subtotal = total.
    return context.get_current_parameters()["total_amount"]


class Order(TimestampMixin, UpdatedAtMixin, Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("total_amount >= 0", name="total_non_negative"),
        CheckConstraint("subtotal >= 0", name="subtotal_non_negative"),
        CheckConstraint("discount_amount >= 0", name="discount_non_negative"),
        # Sales statistics select orders by creation date.
        Index("ix_orders_created_at", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True, nullable=False)
    status: Mapped[OrderStatus] = mapped_column(
        Enum(
            OrderStatus,
            name="order_status",
            native_enum=False,
            length=20,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        default=OrderStatus.PENDING,
        index=True,
        nullable=False,
    )
    # total_amount = subtotal - discount_amount (never below 0): what the customer pays.
    total_amount: Mapped[Decimal] = mapped_column(Numeric(ORDER_TOTAL_PRECISION, 2), nullable=False)
    # Sum of the items before the discount.
    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(ORDER_TOTAL_PRECISION, 2), default=_subtotal_default, nullable=False
    )
    discount_amount: Mapped[Decimal] = mapped_column(
        Numeric(ORDER_TOTAL_PRECISION, 2),
        default=Decimal("0.00"),
        server_default="0",
        nullable=False,
    )
    # Snapshot of the promo code string used at checkout (not a foreign key: the order keeps it
    # even if the code is deleted later). Codes cannot be renamed, so it identifies the code.
    promo_code: Mapped[str | None] = mapped_column(String(32))
    shipping_address: Mapped[str] = mapped_column(Text, nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(32))
    comment: Mapped[str | None] = mapped_column(Text)

    user: Mapped["User"] = relationship(back_populates="orders")
    # Explicit order: without ORDER BY the database may return the items in any order.
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="OrderItem.id",
    )


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = (CheckConstraint("quantity > 0", name="quantity_positive"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    # Nullable: the product may be deleted later, the order keeps a snapshot of name/price.
    # Indexed: ON DELETE SET NULL looks rows up by product_id when a product is deleted.
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), index=True
    )
    product_name: Mapped[str] = mapped_column(String(200), nullable=False)
    product_name_en: Mapped[str | None] = mapped_column(String(200))
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)

    order: Mapped["Order"] = relationship(back_populates="items")
