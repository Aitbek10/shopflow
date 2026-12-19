from fastapi import APIRouter

from app.api.deps import AdminUser, ClientAddress, CurrentUser, DbSession
from app.api.params import IdPath, Limit, Offset
from app.core.security import create_access_token
from app.models.user import User
from app.schemas.common import Page
from app.schemas.user import UserAdminUpdate, UserMeUpdated, UserRead, UserUpdate
from app.services import users as user_service

router = APIRouter(prefix="/users", tags=["users"])


# NOTE: the /me routes must stay above /{user_id}.
@router.get("/me", response_model=UserRead)
def read_me(current_user: CurrentUser) -> User:
    return current_user


@router.patch("/me")
def update_me(
    data: UserUpdate, current_user: CurrentUser, db: DbSession, client: ClientAddress
) -> UserMeUpdated:
    """Change your name and/or password.

    A new `password` requires `current_password` (400 if it is missing or wrong). Changing the
    password revokes every access token issued so far, including the one used for this request;
    the response then contains a new `access_token`.
    """
    user = user_service.update_user(db, current_user, data, client=client)
    result = UserMeUpdated.model_validate(user)
    if data.password is not None:
        result.access_token = create_access_token(user.id, version=user.token_version)
        result.token_type = "bearer"
    return result


@router.get("")
def list_users(
    db: DbSession,
    _admin: AdminUser,
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[UserRead]:
    users, total = user_service.list_users(db, limit=limit, offset=offset)
    return Page[UserRead](
        items=[UserRead.model_validate(user) for user in users],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{user_id}", response_model=UserRead)
def read_user(user_id: IdPath, db: DbSession, _admin: AdminUser) -> User:
    return user_service.get_user(db, user_id)


@router.patch("/{user_id}", response_model=UserRead)
def update_user(user_id: IdPath, data: UserAdminUpdate, db: DbSession, admin: AdminUser) -> User:
    """Admins may not deactivate themselves or revoke their own admin rights (400).

    Deactivating a user or revoking their admin rights also revokes their access tokens.
    """
    user = user_service.get_user(db, user_id)
    return user_service.admin_update_user(db, user, data, admin=admin)
