from ipaddress import IPv6Address, IPv6Network, ip_address
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.privacy import hide_personal_data
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User
from app.services.demo_rules import DEMO_ADMIN_READ_ONLY, is_demo_admin

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_PREFIX}/auth/login")
optional_oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_PREFIX}/auth/login", auto_error=False
)

DbSession = Annotated[Session, Depends(get_db)]


def _client_key(address: str) -> str | None:
    """A normalized IP address, or None if ``address`` is not one.

    IPv6 clients are identified by their /64 network: one customer usually gets at least a whole
    /64, so counting single addresses would let them escape every per-client limit.
    """
    try:
        ip = ip_address(address.strip())
    except ValueError:
        return None
    if not isinstance(ip, IPv6Address):
        return str(ip)
    if ip.ipv4_mapped is not None:
        return str(ip.ipv4_mapped)
    return str(IPv6Network((int(ip), 64), strict=False))


def get_client_address(request: Request) -> str:
    """The client's IP address, the key of every per-client limit.

    Behind nginx this is the real client: uvicorn trusts the X-Forwarded-For header only from the
    proxy network (FORWARDED_ALLOW_IPS). Hosts whose edge proxy sets a header of its own that
    clients cannot forge (Render: CF-Connecting-IP) name it in CLIENT_IP_HEADER.
    """
    if settings.CLIENT_IP_HEADER:
        values = request.headers.getlist(settings.CLIENT_IP_HEADER)
        client = _client_key(values[0]) if len(values) == 1 else None
        if client is not None:
            return client
    peer = request.client.host if request.client else ""
    return _client_key(peer) or peer


ClientAddress = Annotated[str, Depends(get_client_address)]


# Requests that cannot change anything: the only ones the read-only demo admin may make.
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


def _authenticate(db: Session, token: str) -> User:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, ValueError, KeyError):
        raise credentials_error from None

    user = db.get(User, user_id)
    if user is None:
        raise credentials_error
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user")
    if payload["ver"] != user.token_version:
        # Issued before the last password change / deactivation / loss of admin rights.
        raise credentials_error
    return user


def _apply_demo_admin_rules(request: Request, user: User) -> None:
    """The shared demo admin may look at everything but change nothing, and other people's
    personal data is masked in every response it gets (app.core.privacy).

    Enforced here, in the dependency every authenticated route uses, so no route can forget it.
    """
    if not is_demo_admin(user):
        return
    hide_personal_data(request)
    if request.method.upper() not in SAFE_METHODS:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=DEMO_ADMIN_READ_ONLY)


def get_current_user(
    request: Request, db: DbSession, token: Annotated[str, Depends(oauth2_scheme)]
) -> User:
    user = _authenticate(db, token)
    _apply_demo_admin_rules(request, user)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_current_admin(user: CurrentUser) -> User:
    if not user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Admin privileges required"
        )
    return user


AdminUser = Annotated[User, Depends(get_current_admin)]


def get_optional_user(
    request: Request,
    db: DbSession,
    token: Annotated[str | None, Depends(optional_oauth2_scheme)],
) -> User | None:
    """Like get_current_user, but returns None for anonymous requests or invalid tokens."""
    if not token:
        return None
    try:
        user = _authenticate(db, token)
    except HTTPException:
        return None
    _apply_demo_admin_rules(request, user)
    return user


OptionalUser = Annotated[User | None, Depends(get_optional_user)]
