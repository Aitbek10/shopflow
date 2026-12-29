"""Product reviews and ratings.

``products.rating_avg`` / ``products.reviews_count`` are recomputed in the same transaction as
every review change. The product row is locked first (``SELECT ... FOR NO KEY UPDATE`` on
PostgreSQL), so concurrent reviews of one product are serialized and the recomputation, a new
statement run after the lock is granted, always sees every committed review: no lost updates.
"""

from collections.abc import Sequence
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import ColumnElement, Select, and_, exists, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Order, OrderItem, OrderStatus, Product, Review, User
from app.models.review import MAX_RATING, MIN_RATING
from app.schemas.review import (
    ANONYMOUS_AUTHOR_NAME,
    ProductReviews,
    RatingSummary,
    ReviewAdminRead,
    ReviewCreate,
    ReviewRead,
    ReviewUpdate,
)
from app.services import catalog
from app.services.demo_rules import DEMO_CANNOT_REVIEW, ensure_not_demo

NOT_FOUND = "Review not found"
DUPLICATE = "You have already reviewed this product"
NOT_AUTHOR = "You can only change your own reviews"


def _verified_purchase() -> ColumnElement[bool]:
    """True if the review's author has a non-cancelled order containing the product."""
    return (
        exists()
        .where(
            OrderItem.order_id == Order.id,
            Order.user_id == Review.user_id,
            OrderItem.product_id == Review.product_id,
            Order.status != OrderStatus.CANCELLED,
        )
        .correlate(Review)
    )


def _author_name(user: User) -> str:
    name = (user.full_name or "").strip()
    return name or ANONYMOUS_AUTHOR_NAME


def _read_stmt() -> Select[Any]:
    return select(Review, _verified_purchase().label("verified"))


def _to_read(review: Review, verified: bool, viewer: User | None) -> ReviewRead:
    return ReviewRead(
        id=review.id,
        product_id=review.product_id,
        rating=review.rating,
        text=review.text,
        author_name=_author_name(review.user),
        verified_purchase=bool(verified),
        is_own=viewer is not None and review.user_id == viewer.id,
        created_at=review.created_at,
        updated_at=review.updated_at,
    )


def _lock_product(db: Session, product_id: int) -> None:
    db.execute(select(Product.id).where(Product.id == product_id).with_for_update(key_share=True))


def _recompute_rating(db: Session, product_id: int) -> None:
    stats = select(func.round(func.avg(Review.rating), 2)).where(Review.product_id == product_id)
    count = select(func.count()).select_from(Review).where(Review.product_id == product_id)
    db.execute(
        update(Product)
        .where(Product.id == product_id)
        .values(rating_avg=stats.scalar_subquery(), reviews_count=count.scalar_subquery())
        .execution_options(synchronize_session=False)
    )


def _load(db: Session, review_id: int, viewer: User | None) -> ReviewRead:
    row = db.execute(
        _read_stmt().where(Review.id == review_id).execution_options(populate_existing=True)
    ).one()
    return _to_read(row[0], row[1], viewer)


def list_product_reviews(
    db: Session, product_id: int, viewer: User | None, *, limit: int, offset: int
) -> ProductReviews:
    product = catalog.get_product(
        db, product_id, include_inactive=viewer is not None and viewer.is_admin
    )
    total = (
        db.scalar(select(func.count()).select_from(Review).where(Review.product_id == product_id))
        or 0
    )
    rows = db.execute(
        _read_stmt()
        .where(Review.product_id == product_id)
        .order_by(Review.created_at.desc(), Review.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    counts = dict(
        db.execute(
            select(Review.rating, func.count())
            .where(Review.product_id == product_id)
            .group_by(Review.rating)
        ).all()
    )
    distribution = {stars: int(counts.get(stars, 0)) for stars in range(MIN_RATING, MAX_RATING + 1)}

    my_review = None
    if viewer is not None:
        own = db.execute(
            _read_stmt().where(Review.product_id == product_id, Review.user_id == viewer.id)
        ).first()
        if own is not None:
            my_review = _to_read(own[0], own[1], viewer)

    return ProductReviews(
        items=[_to_read(review, verified, viewer) for review, verified in rows],
        total=total,
        limit=limit,
        offset=offset,
        summary=RatingSummary(
            average=Decimal(product.rating_avg) if product.rating_avg is not None else None,
            count=product.reviews_count,
            distribution=distribution,
        ),
        my_review=my_review,
    )


def create_review(db: Session, user: User, product_id: int, data: ReviewCreate) -> ReviewRead:
    ensure_not_demo(user, DEMO_CANNOT_REVIEW)
    catalog.get_product(db, product_id)  # 404 unless it exists and is active
    try:
        _lock_product(db, product_id)
        duplicate = db.scalar(
            select(exists().where(Review.product_id == product_id, Review.user_id == user.id))
        )
        if duplicate:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=DUPLICATE)
        review = Review(product_id=product_id, user_id=user.id, rating=data.rating, text=data.text)
        db.add(review)
        db.flush()
        _recompute_rating(db, product_id)
        db.commit()
    except IntegrityError:
        # A concurrent request of the same user created the review first.
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=DUPLICATE) from None
    except Exception:
        db.rollback()
        raise
    return _load(db, review.id, user)


def get_review(db: Session, review_id: int) -> Review:
    review = db.get(Review, review_id)
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)
    return review


def update_review(db: Session, review: Review, user: User, data: ReviewUpdate) -> ReviewRead:
    ensure_not_demo(user, DEMO_CANNOT_REVIEW)
    if review.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=NOT_AUTHOR)
    changes = data.model_dump(exclude_unset=True)
    if "rating" in changes and changes["rating"] is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Field(s) cannot be null: rating",
        )
    try:
        _lock_product(db, review.product_id)
        for name, value in changes.items():
            setattr(review, name, value)
        db.flush()
        _recompute_rating(db, review.product_id)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _load(db, review.id, user)


def delete_review(db: Session, review: Review, user: User) -> None:
    if review.user_id != user.id and not user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=NOT_AUTHOR)
    product_id = review.product_id
    try:
        _lock_product(db, product_id)
        db.delete(review)
        db.flush()
        _recompute_rating(db, product_id)
        db.commit()
    except Exception:
        db.rollback()
        raise


def list_all_reviews(
    db: Session,
    *,
    limit: int,
    offset: int,
    product_id: int | None = None,
    rating: int | None = None,
) -> tuple[Sequence[ReviewAdminRead], int]:
    filters: list[ColumnElement[bool]] = []
    if product_id is not None:
        filters.append(Review.product_id == product_id)
    if rating is not None:
        filters.append(Review.rating == rating)
    condition = and_(*filters) if filters else None

    count_stmt = select(func.count()).select_from(Review)
    page_stmt = _read_stmt().order_by(Review.created_at.desc(), Review.id.desc())
    if condition is not None:
        count_stmt = count_stmt.where(condition)
        page_stmt = page_stmt.where(condition)
    total = db.scalar(count_stmt) or 0
    rows = db.execute(page_stmt.limit(limit).offset(offset)).all()
    items = [
        ReviewAdminRead(
            id=review.id,
            product_id=review.product_id,
            product_name=review.product.name,
            product_name_en=review.product.name_en,
            product_slug=review.product.slug,
            user_id=review.user_id,
            author_email=review.user.email,
            author_name=_author_name(review.user),
            rating=review.rating,
            text=review.text,
            verified_purchase=bool(verified),
            created_at=review.created_at,
            updated_at=review.updated_at,
        )
        for review, verified in rows
    ]
    return items, total
