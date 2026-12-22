from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import ClientAddress, DbSession
from app.core.config import settings
from app.core.security import create_access_token
from app.models.user import User
from app.schemas.auth import (
    DemoLoginRequest,
    DemoLoginStatus,
    PasswordResetConfirm,
    PasswordResetRequest,
    Token,
)
from app.schemas.common import Message
from app.schemas.user import UserCreate, UserRead
from app.services import demo as demo_service
from app.services import password_reset
from app.services import users as user_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: DbSession) -> User:
    """Create a regular (non-admin) customer account; 409 if the email is already taken."""
    return user_service.create_user(db, data)


@router.post("/login")
def login(
    form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DbSession, client: ClientAddress
) -> Token:
    """OAuth2 password flow: `username` is the email. Returns a bearer access token.

    After 5 failed attempts for the same email from the same client, further attempts are
    refused with 429 (and a Retry-After header) for an exponentially growing delay.
    """
    user = user_service.authenticate(db, form.username, form.password, client=client)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user")
    return Token(access_token=create_access_token(user.id, version=user.token_version))


@router.get("/demo-login")
def demo_login_status() -> DemoLoginStatus:
    """Whether the one-click demo login is available (DEMO_LOGIN_ENABLED)."""
    return DemoLoginStatus(enabled=settings.DEMO_LOGIN_ENABLED)


@router.post("/demo-login")
def demo_login(data: DemoLoginRequest, db: DbSession, client: ClientAddress) -> Token:
    """One-click demo access for portfolio visitors. Returns a bearer token like /auth/login.

    * `customer`: a NEW personal demo shopper every time (its own cart, favorites and orders),
      removed automatically after DEMO_ACCOUNT_TTL_HOURS.
    * `admin`: the shared demo admin. Read-only: every request that would change something gets
      403 `Demo admin is read-only`; other people's emails, names, addresses, phones and order
      comments are masked in every response it receives.

    Demo accounts cannot log in with a password, change their profile or write reviews.
    404 `Demo login is disabled` unless enabled; 429 (+ Retry-After) after 10 demo logins from
    one client in 15 minutes.
    """
    user = demo_service.demo_login(db, data.role, client=client)
    return Token(access_token=create_access_token(user.id, version=user.token_version))


RESET_REQUESTED = (
    "If an active account with this email exists, a password reset link has been created. "
    "Demo: no email is sent, the link is written to the server log."
)


@router.post(
    "/password-reset/request", status_code=status.HTTP_202_ACCEPTED, response_model=Message
)
def request_password_reset(
    data: PasswordResetRequest, db: DbSession, client: ClientAddress
) -> Message:
    """ "Forgot password": create a one-time reset link for the account and "email" it.

    Always 202 with the same body, whether or not the email is registered (no enumeration).
    The link is valid for PASSWORD_RESET_TOKEN_TTL_MINUTES. Demo: the email is NOT sent, the
    message with the link only goes to the server log (logger `app.email`). Limited to 3 requests
    per email and 10 per client in 15 minutes (429 + Retry-After).
    """
    password_reset.request_reset(db, data.email, client=client)
    return Message(detail=RESET_REQUESTED)


@router.post("/password-reset/confirm", status_code=status.HTTP_204_NO_CONTENT)
def confirm_password_reset(data: PasswordResetConfirm, db: DbSession) -> None:
    """Set a new password with the token from the reset link (same rules as registration).

    400 `Invalid or expired password reset token` for an unknown, used or expired token (or a
    blocked account). On success every access token issued so far stops working: log in again.
    """
    password_reset.confirm_reset(db, data.token, data.new_password)
