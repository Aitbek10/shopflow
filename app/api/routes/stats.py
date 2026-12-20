from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import AfterValidator

from app.api.deps import AdminUser, DbSession
from app.schemas.stats import SalesStats
from app.services import stats as stats_service

router = APIRouter(prefix="/stats", tags=["stats"])


def _check_period(value: int) -> int:
    if value not in stats_service.ALLOWED_PERIODS:
        raise ValueError(
            f"days must be one of {', '.join(map(str, stats_service.ALLOWED_PERIODS))}"
        )
    return value


Period = Annotated[int, Query(description="7, 30 or 90"), AfterValidator(_check_period)]


@router.get("/sales", response_model=SalesStats)
def sales_stats(db: DbSession, _admin: AdminUser, days: Period = 30) -> SalesStats:
    """Sales of the last `days` UTC days, today included (admin): daily orders and revenue,
    totals, orders by status and the top 5 products by revenue.

    Revenue counts paid, shipped and delivered orders (after discounts); `orders` counts all
    non-cancelled orders.
    """
    return stats_service.sales_stats(db, days)
