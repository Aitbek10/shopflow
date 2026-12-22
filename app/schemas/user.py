from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import BCRYPT_MAX_BYTES
from app.schemas.common import InputModel


def validate_password(value: str | None) -> str | None:
    if value is not None and len(value.encode("utf-8")) > BCRYPT_MAX_BYTES:
        raise ValueError(f"Password must be at most {BCRYPT_MAX_BYTES} bytes long")
    return value


class UserCreate(InputModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str | None = Field(default=None, max_length=255)

    _check_password = field_validator("password")(validate_password)


class UserUpdate(InputModel):
    """Fields a user may change about themselves.

    Changing ``password`` requires ``current_password``; it revokes every access token issued so
    far, and the response carries a new one.
    """

    full_name: str | None = Field(default=None, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=72)
    current_password: str | None = Field(default=None, max_length=128)

    _check_password = field_validator("password")(validate_password)


class UserAdminUpdate(InputModel):
    """Fields an admin may change about any user."""

    full_name: str | None = Field(default=None, max_length=255)
    is_active: bool | None = None
    is_admin: bool | None = None


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str | None
    is_active: bool
    is_admin: bool
    # Account of the one-click demo login (temporary demo shopper or read-only demo admin).
    is_demo: bool = False
    created_at: datetime


class UserMeUpdated(UserRead):
    """PATCH /users/me response: after a password change it carries a fresh access token,
    because the token used for the request has just been revoked."""

    access_token: str | None = None
    token_type: str | None = None
