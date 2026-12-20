from fastapi import APIRouter, status

from app.api.deps import CurrentUser, DbSession
from app.api.params import IdPath, Limit, Offset
from app.schemas.common import Page
from app.schemas.product import ProductRead
from app.services import favorites as favorite_service

router = APIRouter(prefix="/favorites", tags=["favorites"])


@router.get("")
def list_favorites(
    db: DbSession, current_user: CurrentUser, limit: Limit = 20, offset: Offset = 0
) -> Page[ProductRead]:
    """The current user's favorite products, most recently added first (inactive ones hidden)."""
    products, total = favorite_service.list_favorites(db, current_user, limit=limit, offset=offset)
    return Page[ProductRead](
        items=[ProductRead.model_validate(product) for product in products],
        total=total,
        limit=limit,
        offset=offset,
    )


# NOTE: must stay above /{product_id}.
@router.get("/ids")
def list_favorite_ids(db: DbSession, current_user: CurrentUser) -> list[int]:
    """Ids of the current user's favorite products (to draw the "hearts" in lists)."""
    return favorite_service.favorite_ids(db, current_user)


@router.put("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def add_favorite(product_id: IdPath, db: DbSession, current_user: CurrentUser) -> None:
    """Add a product to favorites (idempotent). 404 if the product does not exist or is
    inactive, 409 if the user already has the maximum of 200 favorites."""
    favorite_service.add_favorite(db, current_user, product_id)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(product_id: IdPath, db: DbSession, current_user: CurrentUser) -> None:
    """Remove a product from favorites (idempotent)."""
    favorite_service.remove_favorite(db, current_user, product_id)
