from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.exceptions import RequestValidationError
from pydantic import AfterValidator

from app.api.deps import AdminUser, DbSession, OptionalUser
from app.api.params import IdPath, IdQuery, Limit, Offset, SlugPath
from app.models import Product, User
from app.schemas.common import MAX_INT32, Lang, Page, reject_nul
from app.schemas.product import (
    ProductCreate,
    ProductRead,
    ProductSort,
    ProductUpdate,
    SearchSuggestions,
)
from app.services import catalog
from app.services import images as image_service
from app.services import search as search_service

router = APIRouter(prefix="/products", tags=["products"])


def _is_admin(user: User | None) -> bool:
    return user is not None and user.is_admin


@router.get("", response_model=Page[ProductRead])
def list_products(
    db: DbSession,
    user: OptionalUser,
    q: Annotated[
        str | None,
        Query(
            max_length=200,
            description="Case-insensitive search in name and description, in both languages",
        ),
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
    lang: Annotated[
        Lang, Query(description="Language of the interface: `sort=name` orders by these names")
    ] = Lang.RU,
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
    products, total = catalog.list_products(
        db, filters, sort=sort, lang=lang, limit=limit, offset=offset
    )
    return Page[ProductRead](
        items=[ProductRead.model_validate(product) for product in products],
        total=total,
        limit=limit,
        offset=offset,
    )


# NOTE: /suggest and /by-ids must stay above /{product_id}.
@router.get("/suggest")
def suggest_products(
    db: DbSession,
    q: Annotated[
        str,
        Query(min_length=1, max_length=100, description="What the visitor has typed so far"),
        AfterValidator(reject_nul),
    ],
    limit: Annotated[int, Query(ge=1, le=10)] = 6,
    lang: Annotated[
        Lang, Query(description="Language of the interface: a product offered as a correction")
    ] = Lang.RU,
) -> SearchSuggestions:
    """Suggestions for the search box: active products and categories whose name contains `q`, in
    either language.

    If no product matches, the query is retried as typed in the other keyboard layout
    ("yfeiybrb" -> "наушники"), then with typo tolerance ("наушнки"); `did_you_mean` is then the
    corrected text to offer ("Возможно, вы искали: ..."), otherwise null. Categories matching the
    query as typed are returned in any case.
    """
    return search_service.suggest(db, q, limit=limit, lang=lang)


MAX_IDS = 24


def parse_product_ids(value: str) -> list[int]:
    """ "3,1,7" -> [3, 1, 7]: duplicates collapsed, order kept. ValueError if invalid."""
    parts = [part.strip() for part in value.split(",") if part.strip()]
    if not parts:
        raise ValueError("ids must contain at least one product id")
    if len(parts) > MAX_IDS:
        raise ValueError(f"ids must contain at most {MAX_IDS} product ids")
    ids: list[int] = []
    for part in parts:
        if not (part.isascii() and part.isdigit()) or not 1 <= int(part) <= MAX_INT32:
            raise ValueError("ids must be a comma-separated list of product ids, e.g. 3,1,7")
        ids.append(int(part))
    return list(dict.fromkeys(ids))


def product_ids_query(
    ids: Annotated[
        str,
        Query(
            max_length=400,
            description=f"Comma-separated product ids, at most {MAX_IDS}, e.g. `3,1,7`",
        ),
    ],
) -> list[int]:
    try:
        return parse_product_ids(ids)
    except ValueError as exc:
        raise RequestValidationError(
            [{"type": "value_error", "loc": ("query", "ids"), "msg": str(exc), "input": ids}]
        ) from None


@router.get("/by-ids", response_model=list[ProductRead])
def get_products_by_ids(
    db: DbSession,
    user: OptionalUser,
    product_ids: Annotated[list[int], Depends(product_ids_query)],
) -> list[Product]:
    """Products in the requested order (recently viewed, comparison). Unknown ids and (except
    for admins) inactive products are skipped; duplicates are collapsed."""
    return catalog.products_by_ids(db, product_ids, include_inactive=_is_admin(user))


@router.get("/slug/{slug}", response_model=ProductRead)
def get_product_by_slug(slug: SlugPath, db: DbSession, user: OptionalUser) -> Product:
    return catalog.get_product_by_slug(db, slug, include_inactive=_is_admin(user))


@router.get("/{product_id}", response_model=ProductRead)
def get_product(product_id: IdPath, db: DbSession, user: OptionalUser) -> Product:
    return catalog.get_product(db, product_id, include_inactive=_is_admin(user))


@router.get("/{product_id}/similar", response_model=list[ProductRead])
def get_similar_products(
    product_id: IdPath,
    db: DbSession,
    user: OptionalUser,
    limit: Annotated[int, Query(ge=1, le=12)] = 4,
) -> Sequence[Product]:
    """Active products similar to this one: the same category first (in stock first, then the
    best rated, then the closest price), padded with other products. 404 like GET /{id}."""
    product = catalog.get_product(db, product_id, include_inactive=_is_admin(user))
    return catalog.similar_products(db, product, limit=limit)


@router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
def create_product(payload: ProductCreate, db: DbSession, _admin: AdminUser) -> Product:
    return catalog.create_product(db, payload)


@router.patch("/{product_id}", response_model=ProductRead)
def update_product(
    product_id: IdPath, payload: ProductUpdate, db: DbSession, _admin: AdminUser
) -> Product:
    product = catalog.get_product(db, product_id, include_inactive=True)
    return catalog.update_product(db, product, payload)


@dataclass(frozen=True, slots=True)
class ImageUpload:
    data: bytes
    content_type: str


async def read_image_upload(request: Request, _admin: AdminUser) -> ImageUpload:
    """The raw request body, read only after the admin check and never beyond the size limit."""
    content_type = image_service.normalize_content_type(request.headers.get("content-type"))
    if content_type not in image_service.ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=image_service.UNSUPPORTED_TYPE,
        )
    too_large = HTTPException(
        status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail=image_service.TOO_LARGE
    )
    declared = request.headers.get("content-length")
    if (
        declared is not None
        and declared.isdigit()
        and int(declared) > image_service.MAX_IMAGE_BYTES
    ):
        raise too_large
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > image_service.MAX_IMAGE_BYTES:
            raise too_large
    return ImageUpload(data=bytes(body), content_type=content_type)


@router.put(
    "/{product_id}/image",
    response_model=ProductRead,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                mime: {"schema": {"type": "string", "format": "binary"}}
                for mime in image_service.ALLOWED_IMAGE_TYPES
            },
        }
    },
)
def upload_product_image(
    product_id: IdPath, db: DbSession, upload: Annotated[ImageUpload, Depends(read_image_upload)]
) -> Product:
    """Upload the product photo (admin): the raw file as the request body.

    Content-Type `image/png`, `image/jpeg` or `image/webp`, at most 2 MB (413 above). The file
    must really be of the declared type (415 otherwise; SVG, GIF and other formats are refused).
    The image is stored in the database and `image_url` becomes
    `/api/v1/products/{id}/image?v=<version>`.
    """
    product = catalog.get_product(db, product_id, include_inactive=True)
    return image_service.save_image(db, product, upload.data, upload.content_type)


@router.delete("/{product_id}/image", response_model=ProductRead)
def delete_product_image(product_id: IdPath, db: DbSession, _admin: AdminUser) -> Product:
    """Remove the uploaded photo (admin). Demo products get their demo art back, others none."""
    product = catalog.get_product(db, product_id, include_inactive=True)
    return image_service.delete_image(db, product)


@router.get(
    "/{product_id}/image",
    response_class=Response,
    responses={200: {"content": {mime: {} for mime in image_service.ALLOWED_IMAGE_TYPES}}},
)
def get_product_image(
    product_id: IdPath,
    request: Request,
    db: DbSession,
    user: OptionalUser,
    v: Annotated[str | None, Query(max_length=64)] = None,
) -> Response:
    """The uploaded photo (public for active products; admins also see inactive ones).

    Cached for a year when `v` matches the current version (the URL changes with every upload),
    otherwise revalidated with the ETag.
    """
    product = catalog.get_product(db, product_id, include_inactive=_is_admin(user))
    image = image_service.get_image(db, product_id)
    etag = f'"{image.sha256}"'
    if not product.is_active:
        cache_control = "private, no-cache"  # visible to admins only
    elif v is not None and v == image_service.image_version(image.sha256):
        cache_control = "public, max-age=31536000, immutable"
    else:
        cache_control = "no-cache"
    headers = {
        "ETag": etag,
        "Cache-Control": cache_control,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Content-Disposition": "inline",
    }
    if_none_match = request.headers.get("if-none-match", "")
    if etag in [tag.strip() for tag in if_none_match.split(",")]:
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)
    return Response(content=image.data, media_type=image.content_type, headers=headers)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: IdPath, db: DbSession, _admin: AdminUser) -> None:
    """Hard-delete a product. Cart items are removed; past orders keep their snapshot."""
    product = catalog.get_product(db, product_id, include_inactive=True)
    catalog.delete_product(db, product)
