from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import AdminUser, CurrentUser, DbSession, OptionalUser
from app.api.params import IdPath, IdQuery, Limit, Offset
from app.models.review import MAX_RATING, MIN_RATING
from app.schemas.common import Page
from app.schemas.review import (
    ProductReviews,
    ReviewAdminRead,
    ReviewCreate,
    ReviewRead,
    ReviewUpdate,
)
from app.services import reviews as review_service

router = APIRouter(tags=["reviews"])


@router.get("/products/{product_id}/reviews")
def list_product_reviews(
    product_id: IdPath,
    db: DbSession,
    user: OptionalUser,
    limit: Limit = 20,
    offset: Offset = 0,
) -> ProductReviews:
    """Reviews of a product, newest first, with the rating summary (public).

    Authors are shown by name ("Покупатель" if they have none), never by email.
    `verified_purchase`: the author has a non-cancelled order with this product.
    """
    return review_service.list_product_reviews(db, product_id, user, limit=limit, offset=offset)


@router.post("/products/{product_id}/reviews", status_code=status.HTTP_201_CREATED)
def create_review(
    product_id: IdPath, data: ReviewCreate, db: DbSession, current_user: CurrentUser
) -> ReviewRead:
    """Rate a product 1-5 with an optional text (one review per user and product, 409)."""
    return review_service.create_review(db, current_user, product_id, data)


@router.get("/reviews")
def list_all_reviews(
    db: DbSession,
    _admin: AdminUser,
    product_id: IdQuery = None,
    rating: Annotated[int | None, Query(ge=MIN_RATING, le=MAX_RATING)] = None,
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[ReviewAdminRead]:
    """All reviews for moderation (admin), newest first."""
    items, total = review_service.list_all_reviews(
        db, limit=limit, offset=offset, product_id=product_id, rating=rating
    )
    return Page[ReviewAdminRead](items=list(items), total=total, limit=limit, offset=offset)


@router.patch("/reviews/{review_id}")
def update_review(
    review_id: IdPath, data: ReviewUpdate, db: DbSession, current_user: CurrentUser
) -> ReviewRead:
    """Change your own review (author only, 403 otherwise)."""
    review = review_service.get_review(db, review_id)
    return review_service.update_review(db, review, current_user, data)


@router.delete("/reviews/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(review_id: IdPath, db: DbSession, current_user: CurrentUser) -> None:
    """Delete a review (its author or an admin, 403 otherwise)."""
    review = review_service.get_review(db, review_id)
    review_service.delete_review(db, review, current_user)
