"""storefront features: images, favorites, reviews, promo codes, password reset

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-20 12:00:00.000000

- ``product_images``: admin-uploaded product photos stored in the database (one per product).
- ``favorites``: products a user marked with the "heart".
- ``reviews`` + denormalized ``products.rating_avg`` / ``products.reviews_count``.
- ``promo_codes`` + ``orders.subtotal`` / ``orders.discount_amount`` / ``orders.promo_code``.
  Existing orders get ``subtotal = total_amount`` and no discount.
- ``password_reset_tokens``: "forgot password" tokens (only their SHA-256 is stored).
- ``ix_orders_created_at``: the sales statistics select orders by date.

Batch operations: SQLite recreates the table, PostgreSQL gets plain ALTER TABLE statements.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DISCOUNT_TYPES = ("percent", "fixed")


def _created_at() -> sa.Column:
    return sa.Column(
        "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
    )


def _updated_at() -> sa.Column:
    return sa.Column(
        "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
    )


def upgrade() -> None:
    """Upgrade schema."""
    # ---- products: rating -------------------------------------------------------------------
    with op.batch_alter_table("products") as batch_op:
        batch_op.add_column(sa.Column("rating_avg", sa.Numeric(precision=3, scale=2)))
        batch_op.add_column(
            sa.Column("reviews_count", sa.Integer(), server_default="0", nullable=False)
        )
        batch_op.create_check_constraint(
            op.f("ck_products_reviews_count_non_negative"), "reviews_count >= 0"
        )

    # ---- orders: discounts ------------------------------------------------------------------
    with op.batch_alter_table("orders") as batch_op:
        batch_op.add_column(sa.Column("subtotal", sa.Numeric(precision=14, scale=2)))
        batch_op.add_column(
            sa.Column(
                "discount_amount",
                sa.Numeric(precision=14, scale=2),
                server_default="0",
                nullable=False,
            )
        )
        batch_op.add_column(sa.Column("promo_code", sa.String(length=32)))
    op.execute("UPDATE orders SET subtotal = total_amount")
    with op.batch_alter_table("orders") as batch_op:
        batch_op.alter_column(
            "subtotal", existing_type=sa.Numeric(precision=14, scale=2), nullable=False
        )
        batch_op.create_check_constraint(
            op.f("ck_orders_subtotal_non_negative"), "subtotal >= 0"
        )
        batch_op.create_check_constraint(
            op.f("ck_orders_discount_non_negative"), "discount_amount >= 0"
        )
    op.create_index("ix_orders_created_at", "orders", ["created_at"], unique=False)

    # ---- new tables -------------------------------------------------------------------------
    op.create_table(
        "product_images",
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("content_type", sa.String(length=32), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        _updated_at(),
        sa.CheckConstraint("size > 0", name=op.f("ck_product_images_size_positive")),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name=op.f("fk_product_images_product_id_products"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("product_id", name=op.f("pk_product_images")),
    )

    op.create_table(
        "favorites",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        _created_at(),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name=op.f("fk_favorites_product_id_products"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_favorites_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", "product_id", name=op.f("pk_favorites")),
    )
    op.create_index(op.f("ix_favorites_product_id"), "favorites", ["product_id"], unique=False)

    op.create_table(
        "reviews",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=True),
        _created_at(),
        _updated_at(),
        sa.CheckConstraint(
            "rating >= 1 AND rating <= 5", name=op.f("ck_reviews_rating_range")
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name=op.f("fk_reviews_product_id_products"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_reviews_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reviews")),
        sa.UniqueConstraint("product_id", "user_id", name="uq_reviews_product_user"),
    )
    op.create_index(op.f("ix_reviews_user_id"), "reviews", ["user_id"], unique=False)

    op.create_table(
        "promo_codes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=True),
        sa.Column(
            "discount_type",
            sa.Enum(*DISCOUNT_TYPES, name="discount_type", native_enum=False, length=10),
            nullable=False,
        ),
        sa.Column("value", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column(
            "min_order_total",
            sa.Numeric(precision=14, scale=2),
            server_default="0",
            nullable=False,
        ),
        sa.Column("max_uses", sa.Integer(), nullable=True),
        sa.Column("used_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("valid_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        _created_at(),
        _updated_at(),
        sa.CheckConstraint("value > 0", name=op.f("ck_promo_codes_value_positive")),
        sa.CheckConstraint(
            "discount_type <> 'percent' OR value <= 90", name=op.f("ck_promo_codes_percent_range")
        ),
        sa.CheckConstraint(
            "min_order_total >= 0", name=op.f("ck_promo_codes_min_order_total_non_negative")
        ),
        sa.CheckConstraint(
            "max_uses IS NULL OR max_uses > 0", name=op.f("ck_promo_codes_max_uses_positive")
        ),
        sa.CheckConstraint("used_count >= 0", name=op.f("ck_promo_codes_used_count_non_negative")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_promo_codes")),
    )
    op.create_index(op.f("ix_promo_codes_code"), "promo_codes", ["code"], unique=True)

    op.create_table(
        "password_reset_tokens",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        _created_at(),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_password_reset_tokens_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_password_reset_tokens")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_password_reset_tokens_token_hash")),
    )
    op.create_index(
        op.f("ix_password_reset_tokens_user_id"),
        "password_reset_tokens",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema (drops reviews, favorites, promo codes, images and reset tokens)."""
    op.drop_index(op.f("ix_password_reset_tokens_user_id"), table_name="password_reset_tokens")
    op.drop_table("password_reset_tokens")

    op.drop_index(op.f("ix_promo_codes_code"), table_name="promo_codes")
    op.drop_table("promo_codes")

    op.drop_index(op.f("ix_reviews_user_id"), table_name="reviews")
    op.drop_table("reviews")

    op.drop_index(op.f("ix_favorites_product_id"), table_name="favorites")
    op.drop_table("favorites")

    op.drop_table("product_images")

    op.drop_index("ix_orders_created_at", table_name="orders")
    with op.batch_alter_table("orders") as batch_op:
        batch_op.drop_constraint(op.f("ck_orders_discount_non_negative"), type_="check")
        batch_op.drop_constraint(op.f("ck_orders_subtotal_non_negative"), type_="check")
        batch_op.drop_column("promo_code")
        batch_op.drop_column("discount_amount")
        batch_op.drop_column("subtotal")

    with op.batch_alter_table("products") as batch_op:
        batch_op.drop_constraint(op.f("ck_products_reviews_count_non_negative"), type_="check")
        batch_op.drop_column("reviews_count")
        batch_op.drop_column("rating_avg")
