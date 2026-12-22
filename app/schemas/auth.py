from enum import StrEnum

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.common import InputModel
from app.schemas.user import validate_password


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class PasswordResetRequest(InputModel):
    email: EmailStr


class PasswordResetConfirm(InputModel):
    # secrets.token_urlsafe(32) is 43 characters; anything much longer is not a token of ours.
    token: str = Field(min_length=1, max_length=200)
    # The same rules as at registration.
    new_password: str = Field(min_length=8, max_length=72)

    _check_password = field_validator("new_password")(validate_password)


class DemoRole(StrEnum):
    CUSTOMER = "customer"  # a new personal demo shopper for every login
    ADMIN = "admin"  # the shared read-only demo admin


class DemoLoginRequest(InputModel):
    role: DemoRole


class DemoLoginStatus(BaseModel):
    enabled: bool
