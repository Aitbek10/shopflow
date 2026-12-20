from fastapi import APIRouter, status

from app.api.deps import AdminUser, DbSession
from app.api.params import IdPath, Limit, Offset
from app.models import PromoCode
from app.schemas.common import Page
from app.schemas.promo_code import PromoCodeCreate, PromoCodeRead, PromoCodeUpdate
from app.services import promo_codes as promo_service

router = APIRouter(prefix="/promo-codes", tags=["promo codes"])


@router.get("")
def list_promo_codes(
    db: DbSession, _admin: AdminUser, limit: Limit = 20, offset: Offset = 0
) -> Page[PromoCodeRead]:
    """All promo codes (admin), newest first."""
    promos, total = promo_service.list_promo_codes(db, limit=limit, offset=offset)
    return Page[PromoCodeRead](
        items=[PromoCodeRead.model_validate(promo) for promo in promos],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=PromoCodeRead, status_code=status.HTTP_201_CREATED)
def create_promo_code(data: PromoCodeCreate, db: DbSession, _admin: AdminUser) -> PromoCode:
    """Create a code (stored upper-case); 409 if it already exists."""
    return promo_service.create_promo_code(db, data)


@router.get("/{promo_id}", response_model=PromoCodeRead)
def get_promo_code(promo_id: IdPath, db: DbSession, _admin: AdminUser) -> PromoCode:
    return promo_service.get_promo_code(db, promo_id)


@router.patch("/{promo_id}", response_model=PromoCodeRead)
def update_promo_code(
    promo_id: IdPath, data: PromoCodeUpdate, db: DbSession, _admin: AdminUser
) -> PromoCode:
    """Partial update; the code itself cannot be renamed (orders keep it as a snapshot)."""
    promo = promo_service.get_promo_code(db, promo_id)
    return promo_service.update_promo_code(db, promo, data)


@router.delete("/{promo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_promo_code(promo_id: IdPath, db: DbSession, _admin: AdminUser) -> None:
    """Delete a code that was never used; otherwise 409 (deactivate it with is_active=false)."""
    promo = promo_service.get_promo_code(db, promo_id)
    promo_service.delete_promo_code(db, promo)
