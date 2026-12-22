import json
import logging
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.routes import (
    auth,
    cart,
    categories,
    favorites,
    health,
    orders,
    products,
    promo_codes,
    reviews,
    stats,
    users,
)
from app.core.config import settings
from app.core.frontend import SecurityHeadersMiddleware, mount_frontend
from app.core.monitoring import init_sentry
from app.core.privacy import DemoPrivacyMiddleware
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


async def validation_error_handler(_request: Request, exc: Exception) -> Response:
    # FastAPI's own answer, made safe for any input: it quotes the invalid values, and a lone
    # surrogate ("\ud800", not encodable as UTF-8) or NaN (not JSON) in them would end in a 500.
    # So non-ASCII characters are escaped and NaN / Infinity become strings.
    errors = exc.errors() if isinstance(exc, RequestValidationError) else []
    detail = json.loads(json.dumps(jsonable_encoder(errors)), parse_constant=str)
    return Response(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content=json.dumps({"detail": detail}),
        media_type="application/json",
    )


def configure_logging() -> None:
    """Make the application's INFO messages visible.

    uvicorn configures only its own loggers, so without a handler the messages of the "app.*"
    loggers below WARNING (e.g. the demo password-reset email of app.email, expired orders) would
    be dropped. Nothing is changed if logging is already configured (tests, a custom log config).
    """
    app_logger = logging.getLogger("app")
    if app_logger.handlers or logging.getLogger().handlers:
        return
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    app_logger.addHandler(handler)
    app_logger.setLevel(logging.INFO)


def create_app() -> FastAPI:
    configure_logging()
    # Before the app is created, so the Sentry integrations can hook into it (no-op without DSN).
    if init_sentry(settings):
        logger.info("Sentry error monitoring is on (environment %s)", settings.ENVIRONMENT)
    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        description=(
            "REST API демо-магазина ShopFlow: каталог, поиск с подсказками, сравнение, отзывы, "
            "избранное, корзина, промокоды, заказы, статистика продаж, JWT-авторизация и "
            "демо-вход в один клик. Товары вымышленные, ничего не продаётся."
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
    # Masks other people's personal data in the responses to the read-only demo admin.
    app.add_middleware(DemoPrivacyMiddleware)
    if settings.FRONTEND_DIST_DIR:
        # No nginx in front (single-service hosting): add the headers nginx would add.
        app.add_middleware(SecurityHeadersMiddleware)
    app.add_exception_handler(DataError, data_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)

    prefix = settings.API_V1_PREFIX
    app.include_router(health.router, prefix=prefix)
    app.include_router(auth.router, prefix=prefix)
    app.include_router(users.router, prefix=prefix)
    app.include_router(categories.router, prefix=prefix)
    app.include_router(products.router, prefix=prefix)
    app.include_router(cart.router, prefix=prefix)
    app.include_router(orders.router, prefix=prefix)
    app.include_router(favorites.router, prefix=prefix)
    app.include_router(reviews.router, prefix=prefix)
    app.include_router(promo_codes.router, prefix=prefix)
    app.include_router(stats.router, prefix=prefix)

    if settings.FRONTEND_DIST_DIR:
        # Last: the storefront's catch-all route must not shadow any API route.
        mount_frontend(app, settings.FRONTEND_DIST_DIR)
    else:

        @app.get("/", include_in_schema=False)
        def root() -> dict[str, str]:
            return {"name": settings.PROJECT_NAME, "version": settings.VERSION, "docs": "/docs"}

    return app


app = create_app()
