"""English texts of the catalog: stored next to the Russian ones, searched together with them."""

import re

import pytest

from app import initial_data
from app.core.config import settings
from app.demo_texts_en import CATEGORIES_EN, PRODUCTS_EN, SPEC_TEXTS_EN
from app.models import Category, Order, OrderItem, Product, User

API = "/api/v1"
CYRILLIC = re.compile(r"[а-яё]", re.IGNORECASE)


@pytest.fixture
def demo_catalog(db, monkeypatch):
    monkeypatch.setattr(settings, "SEED_DEMO_DATA", True)
    initial_data.seed_demo_data(db)


# ---------- the demo texts ----------


def test_every_demo_text_is_translated():
    assert set(CATEGORIES_EN) == {demo.slug for demo in initial_data.DEMO_CATEGORIES}
    assert set(PRODUCTS_EN) == {demo.slug for demo in initial_data.DEMO_PRODUCTS}
    rows = [row for demo in initial_data.DEMO_PRODUCTS for row in demo.specs]
    assert set(SPEC_TEXTS_EN) == {text for row in rows for text in row}
    english = [
        *(text for texts in (*CATEGORIES_EN.values(), *PRODUCTS_EN.values()) for text in texts),
        *SPEC_TEXTS_EN.values(),
    ]
    assert [text for text in english if CYRILLIC.search(text)] == []
    names = [texts.name for texts in PRODUCTS_EN.values()]
    assert len(set(names)) == len(names)


def test_demo_catalog_is_seeded_in_both_languages(client, demo_catalog):
    for item in client.get(f"{API}/products?limit=100").json()["items"]:
        assert CYRILLIC.search(item["name"]) and not CYRILLIC.search(item["name_en"])
        assert item["description_en"] == PRODUCTS_EN[item["slug"]].description
        assert item["category"]["name_en"] == CATEGORIES_EN[item["category"]["slug"]].name
        assert all(spec["name_en"] and spec["value_en"] for spec in item["specs"])


def test_backfill_translates_an_older_catalog_but_not_what_the_admin_wrote(db, demo_catalog):
    def product(slug):
        return db.query(Product).filter_by(slug=slug).one()

    old = [{"name": spec["name"], "value": spec["value"]} for spec in product("vega-14").specs]
    for item in db.query(Product):
        item.name_en = item.description_en = None
        item.specs = [{"name": s["name"], "value": s["value"]} for s in item.specs]
    for category in db.query(Category):
        category.name_en = category.description_en = None
    product("orion-15").name = "Ноутбук моей мечты"
    product("boom-mini").name_en = "My speaker"
    product("lumi-e27").specs = [{"name": "Цвет", "value": "Белый"}, *product("lumi-e27").specs[:1]]
    user = User(email="old@example.com", hashed_password="x")
    db.add(user)
    db.flush()
    for name in ("Ноутбук Vega 14", "Снятый с продажи товар"):
        item = OrderItem(product_name=name, unit_price=1, quantity=1)
        db.add(Order(user_id=user.id, total_amount=1, shipping_address="x", items=[item]))
    db.commit()

    initial_data.backfill_demo_translations(db)
    db.expire_all()

    assert product("vega-14").name_en == "Vega 14 Laptop"
    assert product("vega-14").specs == initial_data.demo_specs("vega-14")
    assert [{"name": s["name"], "value": s["value"]} for s in product("vega-14").specs] == old
    assert db.query(Category).filter_by(slug="audio").one().name_en == "Audio"
    # Renamed: no English name of another product, but the description is still the demo one.
    assert product("orion-15").name_en is None
    assert product("orion-15").description_en == PRODUCTS_EN["orion-15"].description
    assert product("boom-mini").name_en == "My speaker"
    colour, kind = product("lumi-e27").specs
    assert colour == {"name": "Цвет", "value": "Белый"}
    assert kind["name_en"] == "Type"
    names = {item.product_name: item.product_name_en for item in db.query(OrderItem)}
    assert names == {"Ноутбук Vega 14": "Vega 14 Laptop", "Снятый с продажи товар": None}

    changed_at = product("vega-14").updated_at
    initial_data.backfill_demo_translations(db)
    db.expire_all()
    assert product("vega-14").updated_at == changed_at


def test_backfill_needs_the_demo_mode(db, demo_catalog, monkeypatch):
    db.query(Product).update({Product.name_en: None})
    db.commit()
    monkeypatch.setattr(settings, "SEED_DEMO_DATA", False)
    initial_data.backfill_demo_translations(db)
    assert db.query(Product).filter(Product.name_en.is_not(None)).count() == 0


# ---------- the admin API ----------


def test_admin_translates_a_product_and_takes_the_translation_back(client, admin_headers):
    payload = {
        "name": "Чайник",
        "slug": "kettle",
        "price": "10.00",
        "name_en": "  Kettle ",
        "description_en": " ",
        "specs": [
            {"name": "Цвет", "value": "Белый", "name_en": "Colour", "value_en": " White "},
            {"name": "Объём", "value": "1 л", "name_en": "", "value_en": None},
        ],
    }
    created = client.post(f"{API}/products", json=payload, headers=admin_headers).json()
    assert (created["name_en"], created["description_en"]) == ("Kettle", None)
    # Rows without a translation have no empty keys.
    assert created["specs"] == [
        {"name": "Цвет", "value": "Белый", "name_en": "Colour", "value_en": "White"},
        {"name": "Объём", "value": "1 л"},
    ]
    url = f"{API}/products/{created['id']}"
    updated = client.patch(url, json={"price": "11.00"}, headers=admin_headers).json()
    assert updated["name_en"] == "Kettle"
    updated = client.patch(url, json={"name_en": ""}, headers=admin_headers).json()
    assert updated["name_en"] is None
    too_long = client.patch(url, json={"name_en": "x" * 201}, headers=admin_headers)
    assert too_long.status_code == 422


def test_admin_translates_a_category(client, admin_headers):
    payload = {"name": "Кухня", "slug": "kitchen", "name_en": "Kitchen", "description_en": ""}
    created = client.post(f"{API}/categories", json=payload, headers=admin_headers).json()
    assert (created["name_en"], created["description_en"]) == ("Kitchen", None)
    url = f"{API}/categories/{created['id']}"
    updated = client.patch(url, json={"description_en": "Pans"}, headers=admin_headers).json()
    assert (updated["name_en"], updated["description_en"]) == ("Kitchen", "Pans")


# ---------- search ----------


@pytest.mark.parametrize("query", ["headphones", "HEADPHONES", "bassline", "наушники bass"])
def test_catalog_search_works_in_both_languages(client, demo_catalog, query):
    found = client.get(f"{API}/products", params={"q": query}).json()["items"]
    assert [item["slug"] for item in found] == ["bassline-700"]


def test_suggestions_work_in_both_languages(client, demo_catalog):
    def suggest(q, **params):
        response = client.get(f"{API}/products/suggest", params={"q": q, **params})
        assert response.status_code == 200
        return response.json()

    laptops = suggest("laptop")
    assert {item["slug"] for item in laptops["products"]} == {"vega-14", "vega-pro-16", "orion-15"}
    assert [category["slug"] for category in laptops["categories"]] == ["laptops"]
    assert laptops["products"][0]["name_en"] == "Vega 14 Laptop"
    assert laptops["did_you_mean"] is None

    # A typo is corrected to a name in the language of the interface.
    assert suggest("headphnes", lang="en")["did_you_mean"] == "Bassline 700 On-Ear Headphones"
    assert suggest("headphnes")["did_you_mean"] == "Накладные наушники Bassline 700"
    # English typed on the Russian layout.
    assert suggest("дфзещз")["did_you_mean"] == "laptop"
    assert client.get(f"{API}/products/suggest?q=a&lang=de").status_code == 422


def test_names_are_sorted_in_the_language_of_the_interface(client, create_product):
    create_product(name="Арбуз", name_en="Watermelon", slug="a")
    create_product(name="Яблоко", name_en="Apple", slug="b")
    create_product(name="Mango", slug="c")

    def order(**params):
        items = client.get(f"{API}/products", params={"sort": "name", **params}).json()["items"]
        return [item["slug"] for item in items]

    assert order(lang="en") == ["b", "c", "a"]
    assert order() == order(lang="ru") == ["c", "a", "b"]


# ---------- snapshots ----------


def test_orders_cart_and_statistics_carry_the_english_name(
    client, user_headers, admin_headers, create_product
):
    product = create_product(name="Чайник", name_en="Kettle", stock=5)
    line = {"product_id": product.id, "quantity": 1}
    cart = client.post(f"{API}/cart/items", json=line, headers=user_headers).json()
    assert cart["items"][0]["product"]["name_en"] == "Kettle"
    address = {"shipping_address": "Demo street 1"}
    order = client.post(f"{API}/orders", json=address, headers=user_headers).json()
    assert order["items"][0]["product_name_en"] == "Kettle"

    # The order keeps the name it was made with.
    url = f"{API}/products/{product.id}"
    client.patch(url, json={"name_en": "Teapot"}, headers=admin_headers)
    kept = client.get(f"{API}/orders/{order['id']}", headers=user_headers).json()
    assert kept["items"][0]["product_name_en"] == "Kettle"

    status = f"{API}/orders/{order['id']}/status"
    client.patch(status, json={"status": "paid"}, headers=admin_headers)
    stats = client.get(f"{API}/stats/sales?days=7", headers=admin_headers).json()
    assert [(top["name"], top["name_en"]) for top in stats["top_products"]] == [
        ("Чайник", "Kettle")
    ]
