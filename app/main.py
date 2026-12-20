import logging
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.routes import auth, cart, categories, health, orders, products, users
from app.core.config import settings
from app.core.frontend import SecurityHeadersMiddleware, mount_frontend
from app.db.session import SessionLocal
from app.services.orders import run_expiry_once

logger = logging.getLogger("app.main")


class JSONCharsetMiddleware:
    """Label JSON responses ``application/json; charset=utf-8``.

    JSON is always UTF-8, but some clients (notably Windows PowerShell 5.1's Invoke-RestMethod)
    decode a body without an explicit charset as ISO-8859-1 and garble Cyrillic text.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_charset(message: Message) -> None:
            if message["type"] == "http.response.start":
                message["headers"] = [
                    (name, b"application/json; charset=utf-8")
                    if name.lower() == b"content-type" and value == b"application/json"
                    else (name, value)
                    for name, value in message.get("headers", [])
                ]
            await send(message)

        await self.app(scope, receive, send_with_charset)


def _expiry_loop(stop: threading.Event, interval: float) -> None:
    while not stop.wait(interval):
        run_expiry_once(SessionLocal)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Cancel unpaid orders past their TTL in the background (every API worker runs this; the
    cancellation is a compare-and-set, so concurrent passes are safe)."""
    stop = threading.Event()
    thread: threading.Thread | None = None
    if settings.PENDING_ORDER_TTL_MINUTES > 0 and settings.ORDER_EXPIRY_INTERVAL_SECONDS > 0:
        thread = threading.Thread(
            target=_expiry_loop,
            args=(stop, settings.ORDER_EXPIRY_INTERVAL_SECONDS),
            name="order-expiry",
            daemon=True,
        )
        thread.start()
    try:
        yield
    finally:
        stop.set()
        if thread is not None:
            thread.join(timeout=5)


async def data_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    # Safety net: a value the database cannot store or compare (out of range, NUL character,
    # numeric overflow) is a client error, not a 500. The engine hides bound parameters, so
    # nothing sensitive is logged here.
    logger.warning("Rejected a request the database could not process: %s", exc.__class__.__name__)
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": "Invalid value: out of range or contains unsupported characters"},
    )


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        description=(
            "REST API интернет-магазина ShopFlow: каталог, корзина, заказы, JWT-авторизация."
        ),
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    if settings.cors_origins_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins_list,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )
    app.add_middleware(JSONCharsetMiddleware)
    if settings.FRONTEND_DIST_DIR:
        # No nginx in front (single-service hosting): add the headers nginx would add.
        app.add_middleware(SecurityHeadersMiddleware)
    app.add_exception_handler(DataError, data_error_handler)

    prefix = settings.API_V1_PREFIX
    app.include_router(health.router, prefix=prefix)
    app.include_router(auth.router, prefix=prefix)
    app.include_router(users.router, prefix=prefix)
    app.include_router(categories.router, prefix=prefix)
    app.include_router(products.router, prefix=prefix)
    app.include_router(cart.router, prefix=prefix)
    app.include_router(orders.router, prefix=prefix)

    if settings.FRONTEND_DIST_DIR:
        # Last: the storefront's catch-all route must not shadow any API route.
        mount_frontend(app, settings.FRONTEND_DIST_DIR)
    else:

        @app.get("/", include_in_schema=False)
        def root() -> dict[str, str]:
            return {"name": settings.PROJECT_NAME, "version": settings.VERSION, "docs": "/docs"}

    return app


app = create_app()
