"""Product images uploaded by admins, stored in the database (see app.models.product_image).

Only PNG, JPEG and WebP are accepted, recognised by their magic bytes, which must match the
declared Content-Type. SVG (can carry scripts), GIF, HTML and anything else are refused, and the
bytes are served back with ``X-Content-Type-Options: nosniff`` and a sandboxing CSP, so an upload
can never become active content on the shop's origin.
"""

import hashlib

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.initial_data import demo_image_url
from app.models import Product, ProductImage

MAX_IMAGE_BYTES = 2 * 1024 * 1024
ALLOWED_IMAGE_TYPES = ("image/png", "image/jpeg", "image/webp")
# The ?v= value in image_url: enough of the hash to change whenever the image changes.
VERSION_LENGTH = 12

TOO_LARGE = "Image is too large (max 2 MB)"
UNSUPPORTED_TYPE = "Unsupported image type: use PNG, JPEG or WebP"
TYPE_MISMATCH = "Image content does not match its declared type"
EMPTY = "Image is empty"
IMAGE_NOT_FOUND = "Product image not found"


def detect_image_type(data: bytes) -> str | None:
    """The MIME type from the file signature, or None if it is not PNG / JPEG / WebP."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def normalize_content_type(header: str | None) -> str:
    """``"image/PNG; charset=x"`` -> ``"image/png"``."""
    return (header or "").split(";", 1)[0].strip().lower()


def validate_image(data: bytes, content_type: str) -> None:
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail=UNSUPPORTED_TYPE
        )
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=EMPTY)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail=TOO_LARGE)
    if detect_image_type(data) != content_type:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail=TYPE_MISMATCH
        )


def image_version(sha256: str) -> str:
    return sha256[:VERSION_LENGTH]


def image_url(product_id: int, sha256: str) -> str:
    return f"{settings.API_V1_PREFIX}/products/{product_id}/image?v={image_version(sha256)}"


def save_image(db: Session, product: Product, data: bytes, content_type: str) -> Product:
    validate_image(data, content_type)
    digest = hashlib.sha256(data).hexdigest()
    image = db.get(ProductImage, product.id)
    if image is None:
        image = ProductImage(product_id=product.id)
        db.add(image)
    image.content_type = content_type
    image.data = data
    image.sha256 = digest
    image.size = len(data)
    product.image_url = image_url(product.id, digest)
    try:
        db.commit()
    except IntegrityError:
        # A concurrent upload for the same product inserted its row first.
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Product image was changed concurrently, please retry",
        ) from None
    db.refresh(product)
    return product


def delete_image(db: Session, product: Product) -> Product:
    """Remove the uploaded image; the product falls back to its demo art (if any) or none."""
    image = db.get(ProductImage, product.id)
    if image is not None:
        db.delete(image)
    product.image_url = demo_image_url(product.slug)
    db.commit()
    db.refresh(product)
    return product


def get_image(db: Session, product_id: int) -> ProductImage:
    image = db.get(ProductImage, product_id)
    if image is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=IMAGE_NOT_FOUND)
    return image
