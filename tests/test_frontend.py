"""Single-service mode: the API process serves the built storefront (FRONTEND_DIST_DIR)."""

from collections.abc import Callable, Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import app.main as main_module
from app.core.config import Settings
from app.core.frontend import ASSET_CACHE, CONTENT_SECURITY_POLICY, NO_CACHE
from app.db.session import get_db
from app.models import Product
from tests.conftest import API, TestingSessionLocal

INDEX_HTML = '<!doctype html><html><body><div id="root"></div></body></html>'
ASSET_JS = "console.log('shopflow');"


@pytest.fixture
def dist_dir(tmp_path: Path) -> Path:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(INDEX_HTML, encoding="utf-8")
    (dist / "assets" / "index-AbC123.js").write_text(ASSET_JS, encoding="utf-8")
    (dist / "favicon.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg'/>", "utf-8")
    (tmp_path / "secret.txt").write_text("outside the build", encoding="utf-8")
    return dist


@pytest.fixture
def spa_client(
    dist_dir: Path, monkeypatch: pytest.MonkeyPatch
) -> Generator[TestClient, None, None]:
    monkeypatch.setattr(main_module.settings, "FRONTEND_DIST_DIR", str(dist_dir))
    spa_app = main_module.create_app()

    def override_get_db() -> Generator[Session, None, None]:
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    spa_app.dependency_overrides[get_db] = override_get_db
    with TestClient(spa_app) as test_client:
        yield test_client


@pytest.mark.parametrize("path", ["/", "/catalog", "/product/nova-x", "/admin/orders?open=4"])
def test_client_routes_get_the_spa_shell(spa_client: TestClient, path: str) -> None:
    response = spa_client.get(path)
    assert response.status_code == 200
    assert response.text == INDEX_HTML
    assert response.headers["content-type"] == "text/html; charset=utf-8"
    assert response.headers["cache-control"] == NO_CACHE
    assert response.headers["content-security-policy"] == CONTENT_SECURITY_POLICY
    assert response.headers["x-frame-options"] == "DENY"


def test_hashed_assets_are_cached_forever(spa_client: TestClient) -> None:
    response = spa_client.get("/assets/index-AbC123.js")
    assert response.status_code == 200
    assert response.text == ASSET_JS
    assert response.headers["cache-control"] == ASSET_CACHE
    assert "charset=utf-8" in response.headers["content-type"]
    assert response.headers["content-security-policy"] == CONTENT_SECURITY_POLICY


def test_other_build_files_are_served(spa_client: TestClient) -> None:
    response = spa_client.get("/favicon.svg")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("image/svg+xml")
    assert response.headers["cache-control"] == NO_CACHE


@pytest.mark.parametrize("path", ["/assets/old-build-123.js", "/images/products/missing.svg"])
def test_missing_static_file_is_404_not_html(spa_client: TestClient, path: str) -> None:
    response = spa_client.get(path)
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")


def test_demo_product_images_are_served(spa_client: TestClient, dist_dir: Path) -> None:
    (dist_dir / "images" / "products").mkdir(parents=True)
    (dist_dir / "images" / "products" / "vega-14.svg").write_text(
        "<svg xmlns='http://www.w3.org/2000/svg'/>", "utf-8"
    )
    response = spa_client.get("/images/products/vega-14.svg")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/svg+xml; charset=utf-8"
    assert response.headers["cache-control"] == NO_CACHE
    assert response.headers["content-security-policy"] == CONTENT_SECURITY_POLICY


@pytest.mark.parametrize(
    ("path", "media_type"),
    [
        ("images/products/3d/vega-14.webp", "image/webp"),
        ("assets/onest-AbC123.woff2", "font/woff2"),
    ],
)
def test_pictures_and_fonts_have_their_type(
    spa_client: TestClient,
    dist_dir: Path,
    monkeypatch: pytest.MonkeyPatch,
    path: str,
    media_type: str,
) -> None:
    # Python 3.12 in a slim container knows neither type; other systems may know them.
    monkeypatch.setattr("starlette.responses.guess_type", lambda *_args, **_kwargs: (None, None))
    file = dist_dir / path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(b"binary")
    response = spa_client.get(f"/{path}")
    assert response.status_code == 200
    assert response.headers["content-type"] == media_type


@pytest.mark.parametrize(
    "path", ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt"]
)
def test_files_outside_the_build_are_never_served(spa_client: TestClient, path: str) -> None:
    response = spa_client.get(path)
    assert "outside the build" not in response.text


def test_api_routes_still_win(
    spa_client: TestClient, create_product: Callable[..., Product]
) -> None:
    create_product(name="Nova X")
    response = spa_client.get(f"{API}/products")
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.headers["content-type"] == "application/json; charset=utf-8"
    # JSON gets the basic security headers but no CSP.
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "content-security-policy" not in response.headers


@pytest.mark.parametrize("path", [f"{API}/no-such-endpoint", "/api", "/api/", "/docs/nothing"])
def test_unknown_backend_paths_are_json_404(spa_client: TestClient, path: str) -> None:
    response = spa_client.get(path)
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_post_to_unknown_api_path_is_not_the_spa(spa_client: TestClient) -> None:
    response = spa_client.post(f"{API}/no-such-endpoint", json={})
    assert response.status_code in (404, 405)
    assert "root" not in response.text


def test_docs_have_no_csp(spa_client: TestClient) -> None:
    response = spa_client.get("/docs")
    assert response.status_code == 200
    assert "swagger" in response.text.lower()
    assert "content-security-policy" not in response.headers
    assert response.headers["x-frame-options"] == "DENY"


def test_without_dist_dir_root_is_the_api_banner(client: TestClient) -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["docs"] == "/docs"
    assert "content-security-policy" not in response.headers


def test_dist_dir_without_index_fails_fast(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main_module.settings, "FRONTEND_DIST_DIR", str(tmp_path))
    with pytest.raises(RuntimeError, match="index.html"):
        main_module.create_app()


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        (
            "postgresql://u:p@ep-x.neon.tech/db?sslmode=require",
            "postgresql+psycopg://u:p@ep-x.neon.tech/db?sslmode=require",
        ),
        ("postgres://u:p@host:5432/db", "postgresql+psycopg://u:p@host:5432/db"),
        ("  postgresql://u:p@host/db  ", "postgresql+psycopg://u:p@host/db"),
        ("postgresql+psycopg://u:p@host/db", "postgresql+psycopg://u:p@host/db"),
        ("sqlite+pysqlite://", "sqlite+pysqlite://"),
    ],
)
def test_hosting_database_urls_use_psycopg(given: str, expected: str) -> None:
    settings = Settings(ENVIRONMENT="test", DATABASE_URL=given, _env_file=None)
    assert expected == settings.DATABASE_URL


def test_blank_frontend_dist_dir_means_disabled() -> None:
    settings = Settings(ENVIRONMENT="test", FRONTEND_DIST_DIR="  ", _env_file=None)
    assert settings.FRONTEND_DIST_DIR is None
