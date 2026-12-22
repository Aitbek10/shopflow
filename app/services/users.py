"""User accounts: lookup, registration, authentication and profile updates.

Note on account enumeration: ``authenticate`` spends the same bcrypt time for unknown emails, but
registration answers 409 for a taken email (the API contract), so it does tell whether an email
is registered. That is accepted; nginx rate-limits ``/api/v1/auth/`` to make bulk probing slow.
"""

from functools import cache

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models.user import User
from app.schemas.user import UserAdminUpdate, UserCreate, UserUpdate
from app.services.demo_rules import DEMO_ACCOUNT_READ_ONLY, ensure_not_demo, is_reserved_demo_email
from app.services.login_throttle import login_throttle


def normalize_email(email: str) -> str:
    return email.strip().lower()


@cache
def _dummy_password_hash() -> str:
    # Used to spend the same bcrypt time for unknown emails as for wrong passwords,
    # so response timing does not reveal which emails are registered.
    return hash_password("dummy-password-for-timing")


def _revoke_tokens(user: User) -> None:
    """Invalidate every access token issued to ``user`` so far (atomic SQL increment)."""
    user.token_version = User.token_version + 1


def _email_taken() -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")


def get_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))


def create_user(db: Session, data: UserCreate, *, is_admin: bool = False) -> User:
    email = normalize_email(data.email)
    # The addresses of the demo login are reserved (answered like any taken address).
    if is_reserved_demo_email(email) or get_user_by_email(db, email) is not None:
        raise _email_taken()

    user = User(
        email=email,
        hashed_password=hash_password(data.password),
        full_name=data.full_name,
        is_admin=is_admin,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # A concurrent registration with the same email won the race.
        db.rollback()
        raise _email_taken() from None
    db.refresh(user)
    return user


def authenticate(db: Session, email: str, password: str, *, client: str = "") -> User | None:
    """Return the user if the credentials are valid (regardless of is_active), else None.

    Repeated failures for the same email from the same ``client`` are throttled (429). Demo
    accounts never log in with a password: they get exactly the answer of a wrong password.
    """
    key = (normalize_email(email), client)
    login_throttle.check(key)

    # A NUL character cannot be stored in PostgreSQL text, so no account can match it; checking
    # here avoids a database error (500) and still spends the usual bcrypt time.
    user = None if "\x00" in email else get_user_by_email(db, email)
    if user is None or user.is_demo or not verify_password(password, user.hashed_password):
        if user is None or user.is_demo:
            verify_password(password, _dummy_password_hash())
        login_throttle.failure(key)
        return None
    login_throttle.success(key)
    return user


def update_user(db: Session, user: User, data: UserUpdate, *, client: str = "") -> User:
    """Apply a user's changes to their own profile.

    A new password requires the current one (so a stolen token alone cannot take the account
    over) and revokes every access token issued before the change. Demo accounts cannot be
    changed (403).
    """
    ensure_not_demo(user, DEMO_ACCOUNT_READ_ONLY)
    changes = data.model_dump(exclude_unset=True)
    password = changes.pop("password", None)
    current_password = changes.pop("current_password", None)
    if password is not None:
        key = (user.email, client)
        login_throttle.check(key)
        if current_password is None or not verify_password(current_password, user.hashed_password):
            login_throttle.failure(key)
            # Same answer for a missing and a wrong current password.
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is missing or incorrect",
            )
        login_throttle.success(key)
        user.hashed_password = hash_password(password)
        _revoke_tokens(user)
    if "full_name" in changes:
        user.full_name = changes["full_name"]
    db.commit()
    db.refresh(user)
    return user


def admin_update_user(db: Session, user: User, data: UserAdminUpdate, *, admin: User) -> User:
    """Apply an admin's changes to any user. Explicit nulls for flags are ignored.

    An admin cannot lock themselves out: deactivating their own account or revoking their own
    admin rights is rejected.
    """
    if user.id == admin.id and (data.is_active is False or data.is_admin is False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot deactivate themselves or revoke their own admin rights",
        )
    changes = data.model_dump(exclude_unset=True)
    if "full_name" in changes:
        user.full_name = changes["full_name"]
    # Losing access (deactivation, admin rights revoked) also revokes the tokens issued so far,
    # so they do not come back to life if the account is re-activated later.
    deactivated = user.is_active and changes.get("is_active") is False
    demoted = user.is_admin and changes.get("is_admin") is False
    if changes.get("is_active") is not None:
        user.is_active = changes["is_active"]
    if changes.get("is_admin") is not None:
        user.is_admin = changes["is_admin"]
    if deactivated or demoted:
        _revoke_tokens(user)
    db.commit()
    db.refresh(user)
    return user


def list_users(db: Session, *, limit: int, offset: int) -> tuple[list[User], int]:
    total = db.scalar(select(func.count()).select_from(User)) or 0
    users = db.scalars(select(User).order_by(User.id).limit(limit).offset(offset)).all()
    return list(users), total
