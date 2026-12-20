from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, Integer, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UpdatedAtMixin

if TYPE_CHECKING:
    from app.models.product import Product
    from app.models.user import User

MIN_RATING = 1
MAX_RATING = 5


class Review(TimestampMixin, UpdatedAtMixin, Base):
    """A customer's rating (1-5) and optional text for a product: one per user and product."""

    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("product_id", "user_id", name="uq_reviews_product_user"),
        CheckConstraint(f"rating >= {MIN_RATING} AND rating <= {MAX_RATING}", name="rating_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # The unique (product_id, user_id) index also serves lookups by product_id.
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str | None] = mapped_column(Text)

    user: Mapped["User"] = relationship(lazy="joined")
    product: Mapped["Product"] = relationship(lazy="joined")
