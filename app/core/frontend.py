"""Serve the built storefront (frontend/dist) from the API process itself.

Used by the single-service deployment (Dockerfile.render / render.yaml), where there is no nginx
in front of the app. The Docker Compose stack does NOT use this: there nginx serves the storefront
and only proxies /api/ and /docs to the API (FRONTEND_DIST_DIR stays unset).

The headers mirror docker/nginx/snippets/*.conf:
* every response gets the basic security headers;
* storefront responses (index.html, /assets/*, other files of the build) also get the
  Content-Security-Policy. The API (JSON) and Swagger UI / ReDoc do not: the docs pages use
  inline scripts and a CDN.
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.responses import FileResponse, Response
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

SECURITY_HEADERS: dict[str, str] = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}

# Same policy as docker/nginx/snippets/spa-headers.conf (see the explanation there).
CONTENT_SECURITY_POLICY = (
    "default-src 'self'; img-src 'self' data: https:; style-src 'self'; script-src 'self'; "
    "connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; "
    "form-action 'self'"
)

ASSET_CACHE = "public, max-age=31536000, immutable"  # file names under /assets/ carry a hash
NO_CACHE = "no-cache"  # index.html and other unhashed files: always revalidate

# Types that Python 3.12 does not know by itself. Without them the browser would get text/plain,
# and with "nosniff" it must not guess that this is a picture or a font.
MEDIA_TYPES = {".webp": "image/webp", ".woff2": "font/woff2"}

# Directories of the build that only hold files: a missing file there is a 404, never index.html.
STATIC_FILE_PREFIXES = ("assets/", "images/")

# Paths that belong to the backend: an unknown path under them is a JSON 404, never index.html.
BACKEND_PREFIXES = ("/api/", "/docs", "/redoc")

SPA_RESPONSE_SCOPE_KEY = "shopflow.spa_response"


class SecurityHeadersMiddleware:
    """Add the basic security headers to every HTTP response, and the CSP to storefront ones."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in SECURITY_HEADERS.items():
                    headers.setdefault(name, value)
                if scope.get(SPA_RESPONSE_SCOPE_KEY):
                    headers.setdefault("Content-Security-Policy", CONTENT_SECURITY_POLICY)
            await send(message)

        await self.app(scope, receive, send_with_headers)


def _is_backend_path(path: str) -> bool:
    return path == "/api" or any(
        path == prefix.rstrip("/") or path.startswith(prefix) for prefix in BACKEND_PREFIXES
    )


def mount_frontend(app: FastAPI, dist_dir: str) -> None:
    """Serve ``dist_dir`` (a Vite build) for every GET that no API route matched.

    Must be called after all API routers are included: the catch-all route is matched last.
    """
    root = Path(dist_dir).resolve()
    index = root / "index.html"
    if not index.is_file():
        raise RuntimeError(f"FRONTEND_DIST_DIR={dist_dir!r} does not contain index.html")

    def file_response(request: Request, path: Path, cache_control: str) -> Response:
        request.scope[SPA_RESPONSE_SCOPE_KEY] = True
        response = FileResponse(path, media_type=MEDIA_TYPES.get(path.suffix.lower()))
        response.headers["Cache-Control"] = cache_control
        if response.media_type and (
            response.media_type.startswith("text/")
            or response.media_type in ("application/javascript", "image/svg+xml")
        ):
            response.headers["Content-Type"] = f"{response.media_type}; charset=utf-8"
        return response

    @app.api_route("/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def storefront(full_path: str, request: Request) -> Response:
        path = "/" + full_path
        if _is_backend_path(path):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")

        candidate = (root / full_path).resolve()
        # Never serve anything outside the build directory (../ tricks, absolute paths).
        inside = candidate == root or root in candidate.parents
        if inside and candidate.is_file():
            is_asset = full_path.startswith("assets/")
            return file_response(request, candidate, ASSET_CACHE if is_asset else NO_CACHE)

        if full_path.startswith(STATIC_FILE_PREFIXES):
            # A missing hashed asset (an old build) or product picture must be a 404, not the
            # HTML page (the storefront then shows its placeholder).
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")
        # Client-side routes (/catalog, /product/..., /admin/...) all get the SPA shell.
        return file_response(request, index, NO_CACHE)
