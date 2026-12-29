"""Catalog business logic: categories and products.

Listing builds a single filtered statement shape that is reused for both the page query and the
``COUNT(*)`` query, so ``total`` always matches the applied filters.
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import ColumnElement, Select, case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Category, Product
from app.schemas.category import CategoryCreate, CategoryUpdate
from app.schemas.common import Lang
from app.schemas.product import ProductCreate, ProductSort, ProductUpdate

# "/" rather than a backslash: a backslash literal in ESCAPE '...' is rendered differently
# depending on PostgreSQL's standard_conforming_strings setting.
LIKE_ESCAPE_CHAR = "/"

# Columns that are NOT NULL in the database: a PATCH may omit them but must not null them.
_CATEGORY_REQUIRED_FIELDS = ("name", "slug")
_PRODUCT_REQUIRED_FIELDS = ("name", "slug", "price", "stock", "is_active", "specs")

# Every sort order ends with the primary key so pagination is deterministic on ties.
_PRODUCT_ORDERING: dict[ProductSort, tuple[ColumnElement[Any], ...]] = {
    ProductSort.NEWEST: (Product.created_at.desc(), Product.id.desc()),
    ProductSort.PRICE_ASC: (Product.price.asc(), Product.id.asc()),
    ProductSort.PRICE_DESC: (Product.price.desc(), Product.id.asc()),
    # lower() gives the same case-insensitive order on PostgreSQL and SQLite.
    ProductSort.NAME: (func.lower(Product.name).asc(), Product.id.asc()),
    # Best rated first; products without reviews (NULL rating) last on every database
    # ("IS NULL" sorts false before true). Ties: more reviews first.
    ProductSort.RATING: (
        Product.rating_avg.is_(None).asc(),
        Product.rating_avg.desc(),
        Product.reviews_count.desc(),
        Product.id.asc(),
    ),
}


@dataclass(frozen=True, slots=True)
class ProductFilters:
    q: str | None = None
    category_id: int | None = None
    category_slug: str | None = None
    min_price: Decimal | None = None
    max_price: Decimal | None = None
    in_stock: bool | None = None  # True: stock > 0, False: stock == 0, None: no filter
    include_inactive: bool = False


def escape_like(value: str, escape_char: str = LIKE_ESCAPE_CHAR) -> str:
    """Escape LIKE wildcards so user input is matched literally."""
    return (
        value.replace(escape_char, escape_char * 2)
        .replace("%", f"{escape_char}%")
        .replace("_", f"{escape_char}_")
    )


def _not_found(entity: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{entity} not found")


def _conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _commit(db: Session, conflict_detail: str) -> None:
    """Commit, turning constraint violations (e.g. a concurrent duplicate insert) into 409."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict(conflict_detail) from None


def _apply_changes(obj: object, changes: dict[str, Any], required: Iterable[str]) -> None:
    null_fields = [field for field in required if field in changes and changes[field] is None]
    if null_fields:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Field(s) cannot be null: {', '.join(null_fields)}",
        )
    for field, value in changes.items():
        setattr(obj, field, value)


# ---------- categories ----------


def list_categories(db: Session) -> Sequence[Category]:
    return db.scalars(select(Category).order_by(Category.name, Category.id)).all()


def get_category(db: Session, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None:
        raise _not_found("Category")
    return category


def _ensure_category_unique(
    db: Session, *, name: str | None, slug: str | None, exclude_id: int | None = None
) -> None:
    for column, value, label in ((Category.name, name, "name"), (Category.slug, slug, "slug")):
        if value is None:
            continue
        stmt = select(Category.id).where(column == value)
        if exclude_id is not None:
            stmt = stmt.where(Category.id != exclude_id)
        if db.scalar(stmt.limit(1)) is not None:
            raise _conflict(f"Category with this {label} already exists")


def create_category(db: Session, data: CategoryCreate) -> Category:
    _ensure_category_unique(db, name=data.name, slug=data.slug)
    category = Category(**data.model_dump())
    db.add(category)
    _commit(db, "Category with this name or slug already exists")
    db.refresh(category)
    return category


def update_category(db: Session, category: Category, data: CategoryUpdate) -> Category:
    changes = data.model_dump(exclude_unset=True)
    _ensure_category_unique(
        db, name=changes.get("name"), slug=changes.get("slug"), exclude_id=category.id
    )
    _apply_changes(category, changes, _CATEGORY_REQUIRED_FIELDS)
    _commit(db, "Category with this name or slug already exists")
    db.refresh(category)
    return category


def delete_category(db: Session, category: Category) -> None:
    # Products are kept: the ORM (and the FK's ON DELETE SET NULL) sets their category_id NULL.
    db.delete(category)
    db.commit()


# ---------- products ----------


def _apply_product_filters[T: tuple[Any, ...]](
    stmt: Select[T], filters: ProductFilters
) -> Select[T]:
    if not filters.include_inactive:
        stmt = stmt.where(Product.is_active.is_(True))
    if filters.q:
        pattern = f"%{escape_like(filters.q)}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(pattern, escape=LIKE_ESCAPE_CHAR),
                Product.description.ilike(pattern, escape=LIKE_ESCAPE_CHAR),
                Product.name_en.ilike(pattern, escape=LIKE_ESCAPE_CHAR),
                Product.description_en.ilike(pattern, escape=LIKE_ESCAPE_CHAR),
            )
        )
    if filters.category_id is not None:
        stmt = stmt.where(Product.category_id == filters.category_id)
    if filters.category_slug is not None:
        # A subquery rather than a JOIN: the page query already LEFT JOINs categories for the
        # eagerly loaded Product.category, so an explicit join would add a second one.
        category_id = select(Category.id).where(Category.slug == filters.category_slug)
        stmt = stmt.where(Product.category_id == category_id.scalar_subquery())
    if filters.min_price is not None:
        stmt = stmt.where(Product.price >= filters.min_price)
    if filters.max_price is not None:
        stmt = stmt.where(Product.price <= filters.max_price)
    if filters.in_stock is True:
        stmt = stmt.where(Product.stock > 0)
    elif filters.in_stock is False:
        stmt = stmt.where(Product.stock == 0)
    return stmt


def list_products(
    db: Session,
    filters: ProductFilters,
    *,
    sort: ProductSort = ProductSort.NEWEST,
    lang: Lang = Lang.RU,
    limit: int = 20,
    offset: int = 0,
) -> tuple[Sequence[Product], int]:
    """Return one page of products matching ``filters`` and the total number of matches.

    ``lang`` is the language the visitor reads the names in: it decides their alphabetical order.
    """
    count_stmt = _apply_product_filters(select(func.count()).select_from(Product), filters)
    total = db.execute(count_stmt).scalar_one()

    ordering = _PRODUCT_ORDERING[sort]
    if sort is ProductSort.NAME and lang is Lang.EN:
        shown_name = func.coalesce(Product.name_en, Product.name)
        ordering = (func.lower(shown_name).asc(), Product.id.asc())
    page_stmt = (
        _apply_product_filters(select(Product), filters)
        .order_by(*ordering)
        .limit(limit)
        .offset(offset)
    )
    return db.scalars(page_stmt).all(), total


def get_product(db: Session, product_id: int, *, include_inactive: bool = False) -> Product:
    product = db.get(Product, product_id)
    if product is None or not (product.is_active or include_inactive):
        raise _not_found("Product")
    return product


def similar_products(db: Session, product: Product, *, limit: int) -> Sequence[Product]:
    """Active products similar to ``product`` (never the product itself).

    Products of the same category come first; the list is padded with other active products when
    the category has too few. Within each group: in stock first, then the best rated (products
    without reviews last), then the closest price.
    """
    ordering: list[ColumnElement[Any]] = []
    if product.category_id is not None:
        ordering.append(case((Product.category_id == product.category_id, 0), else_=1))
    ordering += [
        case((Product.stock > 0, 0), else_=1),
        Product.rating_avg.is_(None).asc(),
        Product.rating_avg.desc(),
        func.abs(Product.price - product.price).asc(),
        Product.id.asc(),
    ]
    return db.scalars(
        select(Product)
        .where(Product.is_active.is_(True), Product.id != product.id)
        .order_by(*ordering)
        .limit(limit)
    ).all()


def products_by_ids(
    db: Session, product_ids: Sequence[int], *, include_inactive: bool = False
) -> list[Product]:
    """The products with these ids, in the given order. Unknown ids (and inactive products,
    unless ``include_inactive``) are skipped."""
    if not product_ids:
        return []
    stmt = select(Product).where(Product.id.in_(product_ids))
    if not include_inactive:
        stmt = stmt.where(Product.is_active.is_(True))
    found = {product.id: product for product in db.scalars(stmt)}
    return [found[product_id] for product_id in product_ids if product_id in found]


def get_product_by_slug(db: Session, slug: str, *, include_inactive: bool = False) -> Product:
    product = db.scalar(select(Product).where(Product.slug == slug))
    if product is None or not (product.is_active or include_inactive):
        raise _not_found("Product")
    return product


def _ensure_product_slug_unique(db: Session, slug: str, exclude_id: int | None = None) -> None:
    stmt = select(Product.id).where(Product.slug == slug)
    if exclude_id is not None:
        stmt = stmt.where(Product.id != exclude_id)
    if db.scalar(stmt.limit(1)) is not None:
        raise _conflict("Product with this slug already exists")


def _ensure_category_exists(db: Session, category_id: int) -> None:
    if db.get(Category, category_id) is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Category not found")


def create_product(db: Session, data: ProductCreate) -> Product:
    _ensure_product_slug_unique(db, data.slug)
    if data.category_id is not None:
        _ensure_category_exists(db, data.category_id)
    product = Product(**data.model_dump())
    db.add(product)
    _commit(db, "Product conflicts with existing data (duplicate slug or missing category)")
    db.refresh(product)
    return product


def update_product(db: Session, product: Product, data: ProductUpdate) -> Product:
    changes = data.model_dump(exclude_unset=True)
    if changes.get("slug") is not None:
        _ensure_product_slug_unique(db, changes["slug"], exclude_id=product.id)
    if changes.get("category_id") is not None:
        _ensure_category_exists(db, changes["category_id"])
    _apply_changes(product, changes, _PRODUCT_REQUIRED_FIELDS)
    _commit(db, "Product conflicts with existing data (duplicate slug or missing category)")
    # Reload server-side values (updated_at) and the eagerly loaded category relationship,
    # which would otherwise be stale after category_id changed.
    db.refresh(product)
    return product


def delete_product(db: Session, product: Product) -> None:
    # Hard delete: the database cascades cart items and nulls order_items.product_id
    # (order items keep their name/price snapshot).
    db.delete(product)
    db.commit()
