"""Sales statistics for the admin dashboard.

Days are UTC calendar days. The orders of the period are bucketed in Python, which gives the
same result on PostgreSQL and SQLite (no database-specific date functions); a demo shop has few
orders, and the query is bounded by the period (index ``ix_orders_created_at``).

* ``orders``: non-cancelled orders created in the period;
* ``revenue``: ``total_amount`` (after discounts) of paid / shipped / delivered orders;
* top products: by item revenue (unit price x quantity, before order-level discounts).
"""

from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Order, OrderItem, OrderStatus
from app.schemas.stats import DailySales, SalesStats, SalesTotals, TopProduct

ALLOWED_PERIODS = (7, 30, 90)
TOP_PRODUCTS = 5
REVENUE_STATUSES = (OrderStatus.PAID, OrderStatus.SHIPPED, OrderStatus.DELIVERED)
ZERO = Decimal("0.00")
CENT = Decimal("0.01")


def _utc_date(value: datetime) -> date:
    # SQLite returns naive datetimes (stored in UTC); PostgreSQL returns aware ones.
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).date()


def sales_stats(db: Session, days: int, *, today: date | None = None) -> SalesStats:
    end = today or datetime.now(UTC).date()
    start = end - timedelta(days=days - 1)
    since = datetime.combine(start, time.min, tzinfo=UTC)
    until = datetime.combine(end + timedelta(days=1), time.min, tzinfo=UTC)
    in_period = (Order.created_at >= since, Order.created_at < until)

    orders = db.execute(
        select(Order.id, Order.created_at, Order.status, Order.total_amount).where(*in_period)
    ).all()

    per_day_orders: dict[date, int] = defaultdict(int)
    per_day_revenue: dict[date, Decimal] = defaultdict(lambda: ZERO)
    by_status = {order_status.value: 0 for order_status in OrderStatus}
    revenue, paid_orders = ZERO, 0
    for _order_id, created_at, order_status, total in orders:
        day = _utc_date(created_at)
        by_status[OrderStatus(order_status).value] += 1
        if order_status != OrderStatus.CANCELLED:
            per_day_orders[day] += 1
        if order_status in REVENUE_STATUSES:
            amount = Decimal(total)
            per_day_revenue[day] += amount
            revenue += amount
            paid_orders += 1

    top: dict[tuple[int | None, str], list[Decimal | int]] = {}
    items = db.execute(
        select(
            OrderItem.product_id,
            OrderItem.product_name,
            OrderItem.product_name_en,
            OrderItem.unit_price,
            OrderItem.quantity,
        )
        .join(Order, Order.id == OrderItem.order_id)
        .where(*in_period, Order.status.in_(REVENUE_STATUSES))
        .order_by(OrderItem.id)
    ).all()
    names: dict[tuple[int | None, str], tuple[str, str | None]] = {}
    for product_id, name, name_en, unit_price, quantity in items:
        # Deleted products (product_id NULL) are grouped by their name snapshot.
        key = (product_id, "" if product_id is not None else name)
        names[key] = (name, name_en)  # the latest snapshot of the name
        entry = top.setdefault(key, [ZERO, 0])
        entry[0] = Decimal(entry[0]) + Decimal(unit_price) * quantity
        entry[1] = int(entry[1]) + quantity

    top_products = sorted(
        (
            TopProduct(
                product_id=key[0],
                name=names[key][0],
                name_en=names[key][1],
                quantity=int(quantity),
                revenue=Decimal(item_revenue).quantize(CENT),
            )
            for key, (item_revenue, quantity) in top.items()
        ),
        key=lambda product: (-product.revenue, -product.quantity, product.name),
    )[:TOP_PRODUCTS]

    average = (
        (revenue / paid_orders).quantize(CENT, rounding=ROUND_HALF_UP) if paid_orders else ZERO
    )
    return SalesStats(
        from_=start,
        to=end,
        days=[
            DailySales(
                date=start + timedelta(days=offset),
                orders=per_day_orders.get(start + timedelta(days=offset), 0),
                revenue=per_day_revenue.get(start + timedelta(days=offset), ZERO).quantize(CENT),
            )
            for offset in range(days)
        ],
        totals=SalesTotals(
            orders=sum(per_day_orders.values()),
            revenue=revenue.quantize(CENT),
            average_order=average,
            cancelled=by_status[OrderStatus.CANCELLED.value],
        ),
        by_status=by_status,
        top_products=top_products,
    )
