from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import ClientAddress, DbSession
from app.core.security import create_access_token
from app.models.user import User
from app.schemas.auth import Token
from app.schemas.user import UserCreate, UserRead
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
