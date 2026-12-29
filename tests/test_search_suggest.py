"""Search suggestions: substring matches, keyboard layout conversion, typo tolerance."""

import pytest
from sqlalchemy import text

from app.services import search as search_service
from app.services.search import NameMatcher, convert_layout
from tests.conftest import API, IS_POSTGRES, engine

SUGGEST = f"{API}/products/suggest"


def suggest(client, q: str, **params) -> dict:
    response = client.get(SUGGEST, params={"q": q} | params)
    assert response.status_code == 200, response.text
    return response.json()


def names(body: dict) -> list[str]:
    return [item["name"] for item in body["products"]]


@pytest.fixture
def catalog(create_category, create_product):
    audio = create_category("Аудио", "audio")
    phones = create_category("Смартфоны", "smartphones")
    create_product("Беспроводные наушники Wave TWS", category=audio, price=7990)
    create_product("Накладные наушники Bassline 700", category=audio, price=12990, stock=0)
    create_product("Наушники-вкладыши Echo", category=audio, price=990)
    create_product("Портативная колонка Boom Mini", category=audio, price=4490)
    create_product("Смартфон Nova X 128 ГБ", category=phones, price=24990)
    create_product("Смартфон Nova X Pro 256 ГБ", category=phones, price=39990)
    create_product("Наушники скрытые", category=audio, is_active=False)
    create_product("Скидка 100% на всё", price=1)
    create_product("Кабель USB_C", price=1)


# ---------- direct matches ----------


def test_products_and_categories_containing_the_query(client, catalog):
    body = suggest(client, "наушники")

    # Name starts with it, then a word starts with it; in stock first within a group.
    assert names(body) == [
        "Наушники-вкладыши Echo",
        "Беспроводные наушники Wave TWS",
        "Накладные наушники Bassline 700",
    ]
    assert body["categories"] == []
    assert body["did_you_mean"] is None
    product = body["products"][0]
    assert set(product) == {"id", "name", "name_en", "slug", "price", "image_url", "category"}
    assert product["category"]["slug"] == "audio"


def test_matching_ignores_case(client, catalog):
    assert names(suggest(client, "NOVA")) == [
        "Смартфон Nova X 128 ГБ",
        "Смартфон Nova X Pro 256 ГБ",
    ]
    assert len(suggest(client, "НАУШНИКИ")["products"]) == 3


def test_categories_are_suggested(client, catalog):
    body = suggest(client, "смарт")
    assert [category["name"] for category in body["categories"]] == ["Смартфоны"]
    assert len(body["products"]) == 2
    assert body["did_you_mean"] is None


def test_products_are_found_even_if_only_a_category_contains_the_query(client, catalog):
    # No product name contains "смартфоны", but the "Смартфон ..." products are what is meant.
    body = suggest(client, "смартфоны")
    assert [category["slug"] for category in body["categories"]] == ["smartphones"]
    assert names(body)[0].startswith("Смартфон Nova X")
    assert body["did_you_mean"] == names(body)[0]


def test_a_category_alone_needs_no_correction(client, catalog):
    body = suggest(client, "аудио")
    assert [category["slug"] for category in body["categories"]] == ["audio"]
    assert (body["products"], body["did_you_mean"]) == ([], None)


def test_limit(client, catalog):
    assert len(suggest(client, "а", limit=2)["products"]) == 2
    assert len(suggest(client, "а")["products"]) == 6
    for bad in (0, 11):
        assert client.get(SUGGEST, params={"q": "а", "limit": bad}).status_code == 422


@pytest.mark.parametrize("q", ["%", "_", "100%", "/"])
def test_like_wildcards_are_matched_literally(client, catalog, q):
    found = names(suggest(client, q))
    assert all(q in name for name in found)
    if q == "%":
        assert found == ["Скидка 100% на всё"]
    if q == "_":
        assert found == ["Кабель USB_C"]


@pytest.mark.parametrize("params", [{"q": ""}, {"q": "x" * 101}, {}, {"q": "a\x00"}])
def test_invalid_queries(client, params):
    assert client.get(SUGGEST, params=params).status_code == 422


def test_blank_query_suggests_nothing(client, catalog):
    assert suggest(client, "   ") == {"products": [], "categories": [], "did_you_mean": None}


# ---------- wrong keyboard layout ----------


@pytest.mark.parametrize(
    ("typed", "meant"),
    [
        ("yfeiybrb", "наушники"),
        ("Yfeiybrb", "Наушники"),
        ("ghbdtn", "привет"),
        (";tktpj", "железо"),
        ("'rhfy", "экран"),
        ("[jhjibq", "хороший"),
        ("vsim", "мышь"),
        ("руддщ", "hello"),
        ("тщмф", "nova"),
    ],
)
def test_convert_layout(typed, meant):
    assert convert_layout(typed) == meant


@pytest.mark.parametrize("query", ["123", "", "  ", "nova наушники", "!?"])
def test_nothing_to_convert(query):
    assert convert_layout(query) is None


def test_wrong_layout_query_is_converted(client, catalog):
    body = suggest(client, "yfeiybrb")
    assert body["did_you_mean"] == "наушники"
    assert len(body["products"]) == 3

    body = suggest(client, "Fel")  # "Ауд" typed on the English layout
    assert [category["slug"] for category in body["categories"]] == ["audio"]
    assert body["did_you_mean"] == "Ауд"

    body = suggest(client, "тщмф")  # "nova" typed on the Russian layout
    assert body["did_you_mean"] == "nova"
    assert len(body["products"]) == 2


# ---------- typos ----------


def test_typos_are_tolerated(client, catalog):
    body = suggest(client, "наушнки")

    assert body["did_you_mean"] == body["products"][0]["name"]
    assert {"Беспроводные наушники Wave TWS", "Накладные наушники Bassline 700"} <= set(names(body))
    assert "Наушники скрытые" not in names(body)  # inactive


def test_typos_in_two_words(client, catalog):
    body = suggest(client, "nova prp")
    assert body["did_you_mean"] == "Смартфон Nova X Pro 256 ГБ"


def test_typo_and_wrong_layout_together(client, catalog):
    body = suggest(client, "rjkjyrf")  # "колонка" typed on the English layout
    assert body["did_you_mean"] == "колонка"
    body = suggest(client, "rjkyrf")  # "колнка": a typo AND the wrong layout
    assert body["did_you_mean"] == "Портативная колонка Boom Mini"


def test_nothing_similar(client, catalog):
    assert suggest(client, "zzqqxx") == {"products": [], "categories": [], "did_you_mean": None}
    assert suggest(client, "нх") == {"products": [], "categories": [], "did_you_mean": None}


def test_python_fallback_is_used_without_pg_trgm(client, catalog, monkeypatch):
    calls = []
    original = search_service._difflib_products

    def spy(*args, **kwargs):
        calls.append(args[1])
        return original(*args, **kwargs)

    monkeypatch.setattr(search_service, "_difflib_products", spy)
    monkeypatch.setattr(search_service, "trigram_available", lambda _db: False)

    assert suggest(client, "смартфн")["did_you_mean"].startswith("Смартфон Nova X")
    assert calls == [["смартфн", "cvfhnay"]]


@pytest.mark.parametrize(
    ("query", "name", "close"),
    [
        ("наушнки", "Беспроводные наушники Wave TWS", True),
        ("колнка", "Портативная колонка Boom Mini", True),
        ("nova pro", "Смартфон Nova X Pro 256 ГБ", True),
        ("умный", "Умная лампа Lumi E27", False),
        ("xyz", "Смартфон Nova X", False),
        ("наушнки", "", False),
        ("!!!", "???", False),
    ],
)
def test_name_similarity(query, name, close):
    assert (NameMatcher(query).similarity(name) >= search_service.DIFFLIB_CUTOFF) is close


def test_fuzzy_matching_scores_repeated_words_once(monkeypatch):
    """The fallback runs for anonymous requests: its cost must not grow with every repetition."""
    matcher = NameMatcher("наушнки")
    scored = []
    original = matcher._matcher.set_seq1
    monkeypatch.setattr(
        matcher._matcher, "set_seq1", lambda run: (scored.append(run), original(run))
    )

    for _ in range(50):
        assert matcher.similarity("Беспроводные наушники") > search_service.DIFFLIB_CUTOFF

    assert len(scored) == len(set(scored)) == 3


# ---------- PostgreSQL pg_trgm ----------


@pytest.fixture
def pg_trgm():
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
    search_service.reset_trigram_cache()
    yield
    search_service.reset_trigram_cache()


@pytest.mark.skipif(not IS_POSTGRES, reason="pg_trgm needs PostgreSQL")
def test_pg_trgm_is_used_when_installed(client, db, catalog, pg_trgm, monkeypatch):
    def no_fallback(*_args, **_kwargs):
        raise AssertionError("the Python fallback must not be needed")

    monkeypatch.setattr(search_service, "_difflib_products", no_fallback)

    assert search_service.trigram_available(db) is True
    body = suggest(client, "наушнки")
    assert body["did_you_mean"] in {
        "Беспроводные наушники Wave TWS",
        "Накладные наушники Bassline 700",
        "Наушники-вкладыши Echo",
    }
    assert "Наушники скрытые" not in names(body)
    assert suggest(client, "смартфн")["did_you_mean"].startswith("Смартфон Nova X")
    assert suggest(client, "rjkyrf")["did_you_mean"] == "Портативная колонка Boom Mini"


@pytest.mark.skipif(not IS_POSTGRES, reason="pg_trgm needs PostgreSQL")
def test_postgresql_without_pg_trgm_falls_back(client, db, catalog):
    with engine.begin() as conn:
        conn.execute(text("DROP EXTENSION IF EXISTS pg_trgm"))
    search_service.reset_trigram_cache()

    assert search_service.trigram_available(db) is False
    assert suggest(client, "наушнки")["products"]
