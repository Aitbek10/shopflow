from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import AfterValidator

from app.api.deps import AdminUser, DbSession, OptionalUser
from app.api.params import IdPath, IdQuery, Limit, Offset, SlugPath
from app.models import Product, User
from app.schemas.common import Page, reject_nul
from app.schemas.product import ProductCreate, ProductRead, ProductSort, ProductUpdate
from app.services import catalog

router = APIRouter(prefix="/products", tags=["products"])


def _is_admin(user: User | None) -> bool:
    return user is not None and user.is_admin


@router.get("", response_model=Page[ProductRead])
def list_products(
    db: DbSession,
    user: OptionalUser,
    q: Annotated[
        str | None,
        Query(max_length=200, description="Case-insensitive search in name and description"),
        AfterValidator(reject_nul),
    ] = None,
    category_id: IdQuery = None,
    category_slug: Annotated[str | None, Query(max_length=140), AfterValidator(reject_nul)] = None,
    min_price: Annotated[Decimal | None, Query(ge=0, max_digits=12, decimal_places=2)] = None,
    max_price: Annotated[Decimal | None, Query(ge=0, max_digits=12, decimal_places=2)] = None,
    in_stock: Annotated[
        bool | None, Query(description="true: only stock > 0, false: only out of stock")
    ] = None,
    sort: ProductSort = ProductSort.NEWEST,
    include_inactive: Annotated[
        bool, Query(description="Admins only: also return inactive products")
    ] = False,
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[ProductRead]:
    """Public product catalog with search, filters, sorting and pagination."""
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="min_price must not be greater than max_price",
        )
    filters = catalog.ProductFilters(
        q=q.strip() if q else None,
        category_id=category_id,
        category_slug=category_slug,
        min_price=min_price,
        max_price=max_price,
        in_stock=in_stock,
        include_inactive=include_inactive and _is_admin(user),
    )
    products, total = catalog.list_products(db, filters, sort=sort, limit=limit, offset=offset)
    return Page[ProductRead](
        items=[ProductRead.model_validate(product) for product in products],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/slug/{slug}", response_model=ProductRead)
def get_product_by_slug(slug: SlugPath, db: DbSession, user: OptionalUser) -> Product:
    return catalog.get_product_by_slug(db, slug, include_inactive=_is_admin(user))


@router.get("/{product_id}", response_model=ProductRead)
def get_product(product_id: IdPath, db: DbSession, user: OptionalUser) -> Product:
    return catalog.get_product(db, product_id, include_inactive=_is_admin(user))


@router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
def create_product(payload: ProductCreate, db: DbSession, _admin: AdminUser) -> Product:
    return catalog.create_product(db, payload)


@router.patch("/{product_id}", response_model=ProductRead)
def update_product(
    product_id: IdPath, payload: ProductUpdate, db: DbSession, _admin: AdminUser
) -> Product:
    product = catalog.get_product(db, product_id, include_inactive=True)
    return catalog.update_product(db, product, payload)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: IdPath, db: DbSession, _admin: AdminUser) -> None:
    """Hard-delete a product. Cart items are removed; past orders keep their snapshot."""
    product = catalog.get_product(db, product_id, include_inactive=True)
    catalog.delete_product(db, product)
