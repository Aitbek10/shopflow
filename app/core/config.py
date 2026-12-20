import logging
from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, field_validator, model_validator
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

    @field_validator("FRONTEND_DIST_DIR", mode="before")
    @classmethod
    def _empty_dist_dir_is_none(cls, value: object) -> object:
        return None if isinstance(value, str) and not value.strip() else value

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


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
