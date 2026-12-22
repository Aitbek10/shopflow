import logging
from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError

logger = logging.getLogger("app.core.config")

# Public placeholders (they are in the repository): never acceptable in production.
DEFAULT_SECRET_KEY = "change-me-in-production"
EXAMPLE_DB_PASSWORD = "change-me-db-password"
MIN_SECRET_KEY_LENGTH = 32

Environment = Literal["development", "production", "test"]


def database_password(url: str) -> str | None:
    """The password embedded in a database URL, or None if there is none / it is unparsable."""
    try:
        return make_url(url).password
    except (ArgumentError, ValueError):
        return None


class Settings(BaseSettings):
    """Application settings, loaded from environment variables / .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        # Validation errors must not echo the settings (SECRET_KEY, DB password, ...) into logs.
        hide_input_in_errors=True,
    )

    PROJECT_NAME: str = "ShopFlow API"
    VERSION: str = "1.0.0"
    # Fail closed: unless development/test is chosen explicitly, the production checks apply.
    # Any other value (e.g. a typo such as "prod") is rejected.
    ENVIRONMENT: Environment = "production"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "postgresql+psycopg://shopflow:shopflow@localhost:5432/shopflow"

    SECRET_KEY: str = DEFAULT_SECRET_KEY
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    # bcrypt work factor. Keep the default in production; tests lower it to stay fast.
    BCRYPT_ROUNDS: int = Field(default=12, ge=4, le=31)

    # Comma-separated list, e.g. "http://localhost:3000,https://shop.example.com"
    CORS_ORIGINS: str = ""

    # Name of the request header with the client's IP address, e.g. "CF-Connecting-IP" on Render.
    # Only for hosts whose edge proxy ALWAYS overwrites (or refuses) that header: anywhere else
    # clients could pick their own address and escape the per-client limits. Leave it empty behind
    # the Docker Compose nginx, which passes the address in X-Forwarded-For.
    CLIENT_IP_HEADER: str | None = Field(default=None, pattern=r"^[A-Za-z0-9-]+$")

    # Directory with the built storefront (frontend/dist). When set, the API process serves it
    # itself (single-service hosting such as Render, see Dockerfile.render). Leave empty behind
    # the Docker Compose nginx, which serves the storefront on its own.
    FRONTEND_DIST_DIR: str | None = None

    FIRST_ADMIN_EMAIL: str | None = None
    FIRST_ADMIN_PASSWORD: str | None = None
    SEED_DEMO_DATA: bool = False

    # Unpaid (pending) orders hold stock. These limits stop one account from hoarding it.
    # At most this many pending orders per user (0 = no limit).
    MAX_PENDING_ORDERS_PER_USER: int = Field(default=3, ge=0)
    # Pending orders older than this are cancelled automatically and their stock is returned
    # (0 = never expire).
    PENDING_ORDER_TTL_MINUTES: int = Field(default=1440, ge=0)
    # How often each API worker looks for expired orders in the background (0 = only lazily,
    # at checkout).
    ORDER_EXPIRY_INTERVAL_SECONDS: int = Field(default=60, ge=0)

    # "Forgot password": how long a reset link stays valid.
    PASSWORD_RESET_TOKEN_TTL_MINUTES: int = Field(default=30, ge=1, le=10080)
    # Public address of the storefront, e.g. "https://shop.example.com", used to build the link
    # in password-reset emails. Empty: the link is relative ("/reset-password?token=...").
    # On Render it defaults to RENDER_EXTERNAL_URL, which Render sets for every web service.
    # Demo: emails are never sent, the message (with the link) is only written to the log.
    PUBLIC_BASE_URL: str = Field(
        default="", validation_alias=AliasChoices("PUBLIC_BASE_URL", "RENDER_EXTERNAL_URL")
    )

    # One-click demo access for portfolio visitors (POST /auth/demo-login): a personal temporary
    # demo shopper, or the shared read-only demo admin that never sees personal data.
    DEMO_LOGIN_ENABLED: bool = False
    # Demo shoppers older than this are cleaned up (a small batch at every demo login).
    DEMO_ACCOUNT_TTL_HOURS: int = Field(default=24, ge=1, le=24 * 365)

    # Optional Telegram notification about every new order (no personal data in it).
    # Both must be set; otherwise notifications are off.
    TELEGRAM_BOT_TOKEN: SecretStr | None = None
    TELEGRAM_CHAT_ID: str | None = Field(default=None, max_length=64)

    # Optional error monitoring with Sentry: off unless SENTRY_DSN is set.
    SENTRY_DSN: SecretStr | None = None
    # Share of requests traced for Sentry performance monitoring (0.0 = errors only).
    SENTRY_TRACES_SAMPLE_RATE: float = Field(default=0.0, ge=0.0, le=1.0)

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def _use_psycopg_driver(cls, value: object) -> object:
        # Hosting providers (Neon, Render, Heroku, ...) hand out "postgres://..." or
        # "postgresql://..." URLs; SQLAlchemy would pick psycopg2 (or fail) for those.
        if isinstance(value, str):
            value = value.strip()
            for scheme in ("postgres://", "postgresql://"):
                if value.startswith(scheme):
                    return "postgresql+psycopg://" + value[len(scheme) :]
        return value

    @field_validator(
        "CLIENT_IP_HEADER",
        "FRONTEND_DIST_DIR",
        "TELEGRAM_BOT_TOKEN",
        "TELEGRAM_CHAT_ID",
        "SENTRY_DSN",
        mode="before",
    )
    @classmethod
    def _blank_is_none(cls, value: object) -> object:
        # Docker Compose passes unset optional variables as empty strings.
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @field_validator("PUBLIC_BASE_URL", mode="after")
    @classmethod
    def _check_public_base_url(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        if value and not (value.startswith(("https://", "http://")) and len(value) > 8):
            raise ValueError("PUBLIC_BASE_URL must start with https:// or http:// (or be empty)")
        return value

    @field_validator("ENVIRONMENT", mode="before")
    @classmethod
    def _normalize_env(cls, value: object) -> object:
        # mode="before": "Production " must be normalized before the Literal check.
        return value.strip().lower() if isinstance(value, str) else value

    @model_validator(mode="after")
    def _check_secrets(self) -> "Settings":
        weak_key = (
            self.SECRET_KEY == DEFAULT_SECRET_KEY or len(self.SECRET_KEY) < MIN_SECRET_KEY_LENGTH
        )
        if self.ENVIRONMENT == "production":
            if weak_key:
                raise ValueError(
                    "SECRET_KEY must be set to a random string of at least "
                    f"{MIN_SECRET_KEY_LENGTH} characters in production"
                )
            if database_password(self.DATABASE_URL) == EXAMPLE_DB_PASSWORD:
                raise ValueError(
                    "The database password is still the example value from .env.example: "
                    "set a real POSTGRES_PASSWORD in production"
                )
        elif self.ENVIRONMENT == "development" and weak_key:
            logger.warning(
                "SECRET_KEY is the public default or shorter than %d characters: anyone can "
                "forge access tokens for this instance. Use ENVIRONMENT=development only on your "
                "own machine; real deployments need ENVIRONMENT=production and a random key.",
                MIN_SECRET_KEY_LENGTH,
            )
        return self

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def telegram_enabled(self) -> bool:
        return self.TELEGRAM_BOT_TOKEN is not None and self.TELEGRAM_CHAT_ID is not None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
