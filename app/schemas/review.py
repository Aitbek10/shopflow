from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field, field_validator

from app.models.review import MAX_RATING, MIN_RATING
from app.schemas.common import InputModel

MAX_REVIEW_TEXT_LENGTH = 2000
# Shown instead of the author's name when they did not set one (the email is never shown).
ANONYMOUS_AUTHOR_NAME = "Покупатель"


def _clean_text(value: str | None) -> str | None:
    if value is None:
        return None
    return value.strip() or None


class ReviewCreate(InputModel):
    rating: int = Field(ge=MIN_RATING, le=MAX_RATING)
    text: str | None = Field(default=None, max_length=MAX_REVIEW_TEXT_LENGTH)

    _clean = field_validator("text")(_clean_text)


class ReviewUpdate(InputModel):
    rating: int | None = Field(default=None, ge=MIN_RATING, le=MAX_RATING)
    text: str | None = Field(default=None, max_length=MAX_REVIEW_TEXT_LENGTH)

    _clean = field_validator("text")(_clean_text)


class ReviewRead(BaseModel):
    """A review as shown on the product page."""

    id: int
    product_id: int
    rating: int
    text: str | None
    author_name: str
    # The author has a non-cancelled order with this product.
    verified_purchase: bool
    # The review was written by the caller (always false for anonymous requests).
    is_own: bool
    created_at: datetime
    updated_at: datetime


class RatingSummary(BaseModel):
    average: Decimal | None  # NULL when there are no reviews
    count: int
    # Number of reviews per star: keys "1" .. "5" (all present, possibly 0).
    distribution: dict[int, int]


class ProductReviews(BaseModel):
    items: list[ReviewRead]
    total: int
    limit: int
    offset: int
    summary: RatingSummary
    # The caller's own review of this product (anywhere in the list), or null.
    my_review: ReviewRead | None = None


class ReviewAdminRead(BaseModel):
    """A review in the moderation list (admin only: includes the author's email)."""

    id: int
    product_id: int
    product_name: str
    product_name_en: str | None = None
    product_slug: str
    user_id: int
    author_email: str
    author_name: str
    rating: int
    text: str | None
    verified_purchase: bool
    created_at: datetime
    updated_at: datetime
