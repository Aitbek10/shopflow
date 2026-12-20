from sqlalchemy import CheckConstraint, ForeignKey, Integer, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import UpdatedAtMixin


class ProductImage(UpdatedAtMixin, Base):
    """A product photo uploaded by an admin, stored in the database itself.

    Hosting such as Render has an ephemeral disk, so files written next to the app would vanish
    on every deploy. One image per product; the bytes are only loaded by the image endpoint
    (there is deliberately no relationship on Product, so catalog queries never fetch them).
    """

    __tablename__ = "product_images"
    __table_args__ = (CheckConstraint("size > 0", name="size_positive"),)

    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), primary_key=True
    )
    content_type: Mapped[str] = mapped_column(String(32), nullable=False)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    size: Mapped[int] = mapped_column(Integer, nullable=False)
