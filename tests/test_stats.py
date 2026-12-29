from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pytest

from app.models import Order, OrderItem, OrderStatus
from app.services import stats as stats_service
from tests.conftest import API

STATS = f"{API}/stats/sales"


@pytest.fixture
def add_order(db, user):
    def _add(created_at, status, total, items=(), *, subtotal=None):
        order = Order(
            user_id=user.id,
            status=status,
            total_amount=Decimal(total),
            subtotal=Decimal(subtotal if subtotal is not None else total),
            discount_amount=Decimal(subtotal or total) - Decimal(total),
            shipping_address="1 Main St",
            created_at=created_at,
            items=[
                OrderItem(
                    product_id=product.id if product else None,
                    product_name=name,
                    unit_price=Decimal(price),
                    quantity=quantity,
                )
                for product, name, price, quantity in items
            ],
        )
        db.add(order)
        db.commit()
        return order

    return _add


def test_stats_require_admin(client, user_headers):
    assert client.get(STATS).status_code == 401
    assert client.get(STATS, headers=user_headers).status_code == 403


@pytest.mark.parametrize("days", ["1", "14", "365", "abc", "0"])
def test_period_must_be_7_30_or_90(client, admin_headers, days):
    assert client.get(STATS, params={"days": days}, headers=admin_headers).status_code == 422


@pytest.mark.parametrize("days", [7, 30, 90])
def test_every_day_is_present(client, admin_headers, days):
    response = client.get(STATS, params={"days": days}, headers=admin_headers)

    assert response.status_code == 200
    body = response.json()
    assert len(body["days"]) == days
    today = datetime.now(UTC).date()
    assert body["to"] == today.isoformat()
    assert body["from"] == (today - timedelta(days=days - 1)).isoformat()
    assert body["days"][0]["date"] == body["from"]
    assert body["days"][-1] == {"date": body["to"], "orders": 0, "revenue": "0.00"}
    assert body["totals"] == {
        "orders": 0,
        "revenue": "0.00",
        "average_order": "0.00",
        "cancelled": 0,
    }
    assert body["by_status"] == {
        "pending": 0,
        "paid": 0,
        "shipped": 0,
        "delivered": 0,
        "cancelled": 0,
    }
    assert body["top_products"] == []


def test_default_period_is_30_days(client, admin_headers):
    assert len(client.get(STATS, headers=admin_headers).json()["days"]) == 30


def test_sales_statistics(db, add_order, create_product):
    phone, case = create_product("Phone", price="1000"), create_product("Case", price="50")
    today = date(2026, 12, 20)
    noon = datetime(2026, 12, 20, 12, tzinfo=UTC)
    yesterday = noon - timedelta(days=1)

    add_order(noon, OrderStatus.PAID, "1800.00", [(phone, "Phone", "1000", 2)], subtotal="2000")
    add_order(noon, OrderStatus.PENDING, "50.00", [(case, "Case", "50", 1)])
    add_order(yesterday, OrderStatus.DELIVERED, "150.00", [(case, "Case", "50", 3)])
    add_order(yesterday, OrderStatus.CANCELLED, "1000.00", [(phone, "Phone", "1000", 1)])
    add_order(yesterday, OrderStatus.SHIPPED, "70.00", [(None, "Old cable (deleted)", "35", 2)])
    # Outside the 7-day window.
    add_order(noon - timedelta(days=7), OrderStatus.PAID, "999.00", [(phone, "Phone", "999", 1)])

    stats = stats_service.sales_stats(db, 7, today=today).model_dump(by_alias=True, mode="json")

    assert (stats["from"], stats["to"]) == ("2026-12-14", "2026-12-20")
    assert stats["days"][-1] == {"date": "2026-12-20", "orders": 2, "revenue": "1800.00"}
    assert stats["days"][-2] == {"date": "2026-12-19", "orders": 2, "revenue": "220.00"}
    assert all(day["orders"] == 0 for day in stats["days"][:-2])
    assert stats["totals"] == {
        "orders": 4,
        "revenue": "2020.00",  # after discounts; pending and cancelled orders excluded
        "average_order": "673.33",
        "cancelled": 1,
    }
    assert stats["by_status"] == {
        "pending": 1,
        "paid": 1,
        "shipped": 1,
        "delivered": 1,
        "cancelled": 1,
    }
    assert stats["top_products"] == [
        {
            "product_id": phone.id,
            "name": "Phone",
            "name_en": None,
            "quantity": 2,
            "revenue": "2000.00",
        },
        {
            "product_id": case.id,
            "name": "Case",
            "name_en": None,
            "quantity": 3,
            "revenue": "150.00",
        },
        {
            "product_id": None,
            "name": "Old cable (deleted)",
            "name_en": None,
            "quantity": 2,
            "revenue": "70.00",
        },
    ]


def test_top_products_limited_to_five(db, add_order, create_product):
    noon = datetime(2026, 12, 20, 12, tzinfo=UTC)
    products = [create_product(f"P{n}") for n in range(7)]
    for n, product in enumerate(products):
        add_order(
            noon, OrderStatus.PAID, str(10 * (n + 1)), [(product, product.name, 10 * (n + 1), 1)]
        )

    stats = stats_service.sales_stats(db, 30, today=date(2026, 12, 20))

    assert [product.name for product in stats.top_products] == ["P6", "P5", "P4", "P3", "P2"]


def test_endpoint_counts_todays_orders(client, admin_headers, add_order, create_product):
    product = create_product(price="10")
    add_order(datetime.now(UTC), OrderStatus.PAID, "10.00", [(product, product.name, "10", 1)])

    body = client.get(STATS, params={"days": 7}, headers=admin_headers).json()

    assert body["totals"]["orders"] == 1
    assert body["totals"]["revenue"] == "10.00"
    assert body["days"][-1]["orders"] == 1
