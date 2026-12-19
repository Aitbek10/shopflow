from collections.abc import Sequence

from fastapi import APIRouter, status

from app.api.deps import AdminUser, DbSession
from app.api.params import IdPath
from app.models import Category
from app.schemas.category import CategoryCreate, CategoryRead, CategoryUpdate
from app.services import catalog

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryRead])
def list_categories(db: DbSession) -> Sequence[Category]:
    """List all categories ordered by name (public)."""
    return catalog.list_categories(db)


@router.get("/{category_id}", response_model=CategoryRead)
def get_category(category_id: IdPath, db: DbSession) -> Category:
    return catalog.get_category(db, category_id)


@router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryCreate, db: DbSession, _admin: AdminUser) -> Category:
    return catalog.create_category(db, payload)


@router.patch("/{category_id}", response_model=CategoryRead)
def update_category(
    category_id: IdPath, payload: CategoryUpdate, db: DbSession, _admin: AdminUser
) -> Category:
    category = catalog.get_category(db, category_id)
    return catalog.update_category(db, category, payload)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: IdPath, db: DbSession, _admin: AdminUser) -> None:
    """Delete a category; its products are kept and become uncategorized."""
    category = catalog.get_category(db, category_id)
    catalog.delete_category(db, category)
