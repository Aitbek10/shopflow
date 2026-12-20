import hashlib

import pytest
from sqlalchemy import func, select

from app.models import Product, ProductImage
from app.services import images as image_service
from tests.conftest import API

PRODUCTS = f"{API}/products"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00\x10JFIF" + b"\x00" * 64
WEBP = b"RIFF" + (76).to_bytes(4, "little") + b"WEBPVP8 " + b"\x00" * 64


def upload(client, headers, product_id, data, content_type="image/png"):
    return client.put(
        f"{PRODUCTS}/{product_id}/image",
        content=data,
        headers={**headers, "Content-Type": content_type},
    )


@pytest.mark.parametrize(
    ("data", "content_type"), [(PNG, "image/png"), (JPEG, "image/jpeg"), (WEBP, "image/webp")]
)
def test_admin_uploads_image(client, db, admin_headers, create_product, data, content_type):
    product = create_product()

    response = upload(client, admin_headers, product.id, data, content_type)

    assert response.status_code == 200, response.text
    digest = hashlib.sha256(data).hexdigest()
    url = f"/api/v1/products/{product.id}/image?v={digest[:12]}"
    assert response.json()["image_url"] == url
    stored = db.get(ProductImage, product.id)
    assert (stored.content_type, stored.size, stored.sha256) == (content_type, len(data), digest)

    image = client.get(url)
    assert image.status_code == 200
    assert image.content == data
    assert image.headers["content-type"] == content_type
    assert image.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert image.headers["etag"] == f'"{digest}"'
    assert image.headers["x-content-type-options"] == "nosniff"
    assert image.headers["content-security-policy"] == "default-src 'none'; sandbox"
    assert image.headers["content-disposition"] == "inline"


def test_replacing_image_changes_url_and_old_version_is_not_cached(
    client, admin_headers, create_product
):
    product = create_product()
    first = upload(client, admin_headers, product.id, PNG).json()["image_url"]
    second = upload(client, admin_headers, product.id, JPEG, "image/jpeg").json()["image_url"]

    assert first != second
    stale = client.get(first)
    assert stale.status_code == 200
    assert stale.content == JPEG
    assert stale.headers["cache-control"] == "no-cache"
    assert client.get(f"{PRODUCTS}/{product.id}/image").headers["cache-control"] == "no-cache"


def test_etag_revalidation(client, admin_headers, create_product):
    product = create_product()
    upload(client, admin_headers, product.id, PNG)
    etag = client.get(f"{PRODUCTS}/{product.id}/image").headers["etag"]

    response = client.get(f"{PRODUCTS}/{product.id}/image", headers={"If-None-Match": etag})

    assert response.status_code == 304
    assert response.content == b""


@pytest.mark.parametrize(("headers_fixture", "expected"), [(None, 401), ("user_headers", 403)])
def test_upload_requires_admin(request, client, db, create_product, headers_fixture, expected):
    product = create_product()
    headers = request.getfixturevalue(headers_fixture) if headers_fixture else {}

    assert upload(client, headers, product.id, PNG).status_code == expected
    assert client.delete(f"{PRODUCTS}/{product.id}/image", headers=headers).status_code == expected
    assert db.scalar(select(func.count()).select_from(ProductImage)) == 0


def test_upload_too_large(client, admin_headers, create_product):
    product = create_product()
    data = PNG + b"\x00" * image_service.MAX_IMAGE_BYTES

    response = upload(client, admin_headers, product.id, data)

    assert response.status_code == 413
    assert response.json()["detail"] == "Image is too large (max 2 MB)"


def test_upload_at_the_limit_is_accepted(client, admin_headers, create_product):
    product = create_product()
    data = PNG + b"\x00" * (image_service.MAX_IMAGE_BYTES - len(PNG))

    assert upload(client, admin_headers, product.id, data).status_code == 200


@pytest.mark.parametrize(
    "content_type",
    ["image/svg+xml", "image/gif", "text/html", "application/octet-stream", ""],
)
def test_upload_rejects_unsupported_types(client, admin_headers, create_product, content_type):
    product = create_product()

    response = upload(client, admin_headers, product.id, PNG, content_type)

    assert response.status_code == 415
    assert response.json()["detail"] == "Unsupported image type: use PNG, JPEG or WebP"


@pytest.mark.parametrize(
    ("data", "content_type"),
    [
        (b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "image/png"),
        (b"<html><script>alert(1)</script></html>", "image/jpeg"),
        (b"GIF89a" + b"\x00" * 32, "image/webp"),
        (JPEG, "image/png"),
        (PNG, "image/webp"),
    ],
)
def test_upload_rejects_content_that_does_not_match(
    client, db, admin_headers, create_product, data, content_type
):
    product = create_product()

    response = upload(client, admin_headers, product.id, data, content_type)

    assert response.status_code == 415
    assert response.json()["detail"] == "Image content does not match its declared type"
    db.expire_all()
    assert db.get(Product, product.id).image_url is None


def test_upload_empty_body(client, admin_headers, create_product):
    product = create_product()

    response = upload(client, admin_headers, product.id, b"")

    assert response.status_code == 400
    assert response.json()["detail"] == "Image is empty"


def test_upload_for_missing_product(client, admin_headers):
    assert upload(client, admin_headers, 999, PNG).status_code == 404


def test_delete_image_resets_url(client, db, admin_headers, create_product):
    product = create_product()
    upload(client, admin_headers, product.id, PNG)

    response = client.delete(f"{PRODUCTS}/{product.id}/image", headers=admin_headers)

    assert response.status_code == 200
    assert response.json()["image_url"] is None
    assert db.scalar(select(func.count()).select_from(ProductImage)) == 0
    assert client.get(f"{PRODUCTS}/{product.id}/image").status_code == 404
    # Idempotent.
    assert client.delete(f"{PRODUCTS}/{product.id}/image", headers=admin_headers).status_code == 200


def test_delete_image_of_demo_product_restores_demo_art(client, admin_headers, create_product):
    product = create_product(slug="vega-14")
    upload(client, admin_headers, product.id, PNG)

    response = client.delete(f"{PRODUCTS}/{product.id}/image", headers=admin_headers)

    assert response.json()["image_url"] == "/images/products/vega-14.svg"


def test_image_of_inactive_product_is_visible_to_admins_only(
    client, admin_headers, user_headers, create_product
):
    product = create_product(is_active=False)
    upload(client, admin_headers, product.id, PNG)
    url = f"{PRODUCTS}/{product.id}/image"

    assert client.get(url).status_code == 404
    assert client.get(url, headers=user_headers).status_code == 404
    response = client.get(url, headers=admin_headers)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-cache"


def test_image_missing(client, create_product):
    product = create_product()
    response = client.get(f"{PRODUCTS}/{product.id}/image")
    assert response.status_code == 404
    assert response.json()["detail"] == "Product image not found"


def test_deleting_product_deletes_its_image(client, db, admin_headers, create_product):
    product = create_product()
    upload(client, admin_headers, product.id, PNG)

    assert client.delete(f"{PRODUCTS}/{product.id}", headers=admin_headers).status_code == 204

    assert db.scalar(select(func.count()).select_from(ProductImage)) == 0


# ---------- image_url validation ----------


@pytest.mark.parametrize(
    "url",
    [
        "https://img.example.com/a.png",
        "/images/products/vega-14.svg",
        "/api/v1/products/1/image?v=abc",
    ],
)
def test_image_url_accepted(client, admin_headers, create_product, url):
    product = create_product()
    response = client.patch(
        f"{PRODUCTS}/{product.id}", json={"image_url": url}, headers=admin_headers
    )
    assert response.status_code == 200, response.text
    assert response.json()["image_url"] == url


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "JavaScript:alert(1)",
        "data:image/svg+xml;base64,PHN2Zz4=",
        "//evil.example.com/a.png",
        "/\\evil.example.com/a.png",
        "http://img.example.com/a.png",
        "https://",
        "ftp://example.com/a.png",
        "images/a.png",
        "/images/a b.png",
        "/images/a\n.png",
        "/images/a\t.png",
    ],
)
def test_image_url_rejected(client, admin_headers, create_product, url):
    product = create_product()
    for response in (
        client.patch(f"{PRODUCTS}/{product.id}", json={"image_url": url}, headers=admin_headers),
        client.post(
            PRODUCTS,
            json={"name": "X", "slug": "x-new", "price": "1.00", "image_url": url},
            headers=admin_headers,
        ),
    ):
        assert response.status_code == 422, (url, response.text)


def test_empty_image_url_clears_it(client, admin_headers, create_product):
    product = create_product()
    client.patch(f"{PRODUCTS}/{product.id}", json={"image_url": "/a.png"}, headers=admin_headers)
    response = client.patch(
        f"{PRODUCTS}/{product.id}", json={"image_url": "  "}, headers=admin_headers
    )
    assert response.json()["image_url"] is None


def test_stored_legacy_image_url_is_still_served(client, db, create_product):
    product = create_product()
    product.image_url = "http://legacy.example.com/a.png"
    db.commit()
    assert client.get(f"{PRODUCTS}/{product.id}").json()["image_url"].startswith("http://")
