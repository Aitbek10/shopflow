"""Favorites ("heart" on a product).

Adding and removing are idempotent. Inactive products stay in the table (they come back if the
product is re-activated) but are hidden from the lists.
"""

from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy import Select, delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Favorite, Product, User
from app.services import catalog

MAX_FAVORITES_PER_USER = 200
LIMIT_REACHED = "Favorites limit reached: remove some products first"


def _visible(user: User) -> Select[tuple[Product]]:
    return (
        select(Product)
        .join(Favorite, Favorite.product_id == Product.id)
        .where(Favorite.user_id == user.id, Product.is_active.is_(True))
    )


def list_favorites(
    db: Session, user: User, *, limit: int, offset: int
) -> tuple[Sequence[Product], int]:
    total = db.scalar(select(func.count()).select_from(_visible(user).subquery())) or 0
    products = db.scalars(
        _visible(user)
        .order_by(Favorite.created_at.desc(), Product.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return products, total


def favorite_ids(db: Session, user: User) -> list[int]:
    return list(
        db.scalars(
            select(Favorite.product_id)
            .join(Product, Product.id == Favorite.product_id)
            .where(Favorite.user_id == user.id, Product.is_active.is_(True))
            .order_by(Favorite.created_at.desc(), Favorite.product_id.desc())
        ).all()
    )


def add_favorite(db: Session, user: User, product_id: int) -> None:
    catalog.get_product(db, product_id)  # 404 unless it exists and is active
    try:
        # Serializes this user's additions, so the limit cannot be raced (FOR NO KEY UPDATE:
        # does not block inserts that reference the user).
        db.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
        if db.get(Favorite, (user.id, product_id)) is not None:
            db.rollback()
            return
        count = db.scalar(
            select(func.count()).select_from(Favorite).where(Favorite.user_id == user.id)
        )
        if (count or 0) >= MAX_FAVORITES_PER_USER:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=LIMIT_REACHED)
        db.add(Favorite(user_id=user.id, product_id=product_id))
        db.commit()
    except IntegrityError:
        # Added concurrently (or the product was deleted meanwhile): nothing to do.
        db.rollback()
    except Exception:
        db.rollback()
        raise


def remove_favorite(db: Session, user: User, product_id: int) -> None:
    db.execute(
        delete(Favorite).where(Favorite.user_id == user.id, Favorite.product_id == product_id)
    )
    db.commit()
