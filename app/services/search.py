"""Search suggestions while typing (``GET /products/suggest``), tolerant of the wrong keyboard
layout and of typos.

Names are searched in both languages (Russian and English), whatever the interface shows.

1. Active products whose name contains the query (case-insensitive; names starting with it
   first, then names with a word starting with it), and categories whose name contains it.
2. No product found: the query is retyped in the other keyboard layout (QWERTY <-> ЙЦУКЕН,
   "yfeiybrb" -> "наушники") and searched again.
3. Still no product: typo-tolerant matching of product names - PostgreSQL ``pg_trgm``
   (``word_similarity``) when the extension is installed (migration 0004 tries to create it),
   then, if that is unavailable or finds nothing, ``difflib`` in Python over the names of the
   active products (at most ``MAX_FUZZY_CANDIDATES``: the demo catalog is small).

When the results come from step 2 or 3, ``did_you_mean`` is the corrected text: the converted
query (2) or the best matching product name in the language of the interface (3). Categories that
contain the query as typed are always suggested, also next to such results ("ноутбуки": the
category and the "Ноутбук ..." products).
"""

import logging
import re
from collections.abc import Sequence
from difflib import SequenceMatcher

from sqlalchemy import ColumnElement, case, func, or_, select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.models import Category, Product
from app.schemas.category import CategoryShort
from app.schemas.common import Lang
from app.schemas.product import ProductSuggestion, SearchSuggestions
from app.services.catalog import LIKE_ESCAPE_CHAR, escape_like

logger = logging.getLogger("app.services.search")

# Typo tolerance is only tried for queries at least this long (shorter ones match too much).
MIN_FUZZY_LENGTH = 3
# pg_trgm word_similarity(query, name) needed for a match (0..1).
TRIGRAM_THRESHOLD = 0.5
# difflib ratio between the query and the closest words of a name needed for a match (0..1).
DIFFLIB_CUTOFF = 0.75
# The Python fallback looks at the names of at most this many active products.
MAX_FUZZY_CANDIDATES = 2000

# The same keys on the US QWERTY and the Russian ЙЦУКЕН layouts.
_LATIN_KEYS = "`qwertyuiop[]asdfghjkl;'zxcvbnm,." + '~QWERTYUIOP{}ASDFGHJKL:"ZXCVBNM<>'
_CYRILLIC_KEYS = "ёйцукенгшщзхъфывапролджэячсмитьбю" + "ЁЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ"
_TO_CYRILLIC = str.maketrans(_LATIN_KEYS, _CYRILLIC_KEYS)
_TO_LATIN = str.maketrans(_CYRILLIC_KEYS, _LATIN_KEYS)
_LATIN_LETTER = re.compile(r"[A-Za-z]")
_CYRILLIC_LETTER = re.compile(r"[ЁёА-я]")
_WORD = re.compile(r"\w+")

TRIGRAM_EXTENSION_QUERY = text(
    "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm')"
)
# Per database (engine URL): is pg_trgm usable? Checked once per process.
_trigram_support: dict[str, bool] = {}


def convert_layout(query: str) -> str | None:
    """The query as if typed in the other keyboard layout, or None if that is not meaningful
    (no letters, or both alphabets mixed)."""
    has_latin = _LATIN_LETTER.search(query) is not None
    has_cyrillic = _CYRILLIC_LETTER.search(query) is not None
    if has_latin == has_cyrillic:
        return None
    converted = query.translate(_TO_CYRILLIC if has_latin else _TO_LATIN)
    return converted if converted != query else None


def _contains(column: ColumnElement[str], needle: str) -> ColumnElement[bool]:
    return func.lower(column).like(f"%{escape_like(needle)}%", escape=LIKE_ESCAPE_CHAR)


def _starts_with(column: ColumnElement[str], prefix: str) -> ColumnElement[bool]:
    return func.lower(column).like(f"{escape_like(prefix)}%", escape=LIKE_ESCAPE_CHAR)


def _find_products(db: Session, query: str, limit: int) -> list[Product]:
    needle = query.lower()
    names = (Product.name, Product.name_en)
    relevance = case(
        (or_(*(_starts_with(name, needle) for name in names)), 0),
        (or_(*(_contains(name, f" {needle}") for name in names)), 1),
        else_=2,
    )
    return list(
        db.scalars(
            select(Product)
            .where(Product.is_active.is_(True), or_(*(_contains(name, needle) for name in names)))
            .order_by(
                relevance,
                case((Product.stock > 0, 0), else_=1),
                func.lower(Product.name),
                Product.id,
            )
            .limit(limit)
        ).all()
    )


def _find_categories(db: Session, query: str, limit: int) -> list[Category]:
    needle = query.lower()
    names = (Category.name, Category.name_en)
    return list(
        db.scalars(
            select(Category)
            .where(or_(*(_contains(name, needle) for name in names)))
            .order_by(
                case((or_(*(_starts_with(name, needle) for name in names)), 0), else_=1),
                func.lower(Category.name),
                Category.id,
            )
            .limit(limit)
        ).all()
    )


# ---------- typo tolerance ----------


def trigram_available(db: Session) -> bool:
    """Whether pg_trgm can be used on this database (cached per process)."""
    engine = db.get_bind().engine
    if engine.dialect.name != "postgresql":
        return False
    key = str(engine.url)  # the password is masked
    if key not in _trigram_support:
        try:
            with db.begin_nested():
                _trigram_support[key] = bool(db.scalar(TRIGRAM_EXTENSION_QUERY))
        except DBAPIError:
            _trigram_support[key] = False
    return _trigram_support[key]


def reset_trigram_cache() -> None:
    _trigram_support.clear()


def _trigram_products(db: Session, queries: Sequence[str], limit: int) -> list[Product] | None:
    """Products matched by pg_trgm, best first; None if the query failed."""
    names = (func.lower(Product.name), func.lower(Product.name_en))
    # greatest() skips the NULLs of products without an English name.
    score = func.greatest(
        *(func.word_similarity(query, name) for query in queries for name in names)
    )
    stmt = (
        select(Product)
        .where(Product.is_active.is_(True), score >= TRIGRAM_THRESHOLD)
        .order_by(score.desc(), Product.id)
        .limit(limit)
    )
    try:
        # A SAVEPOINT: if the function is missing after all, the session stays usable.
        with db.begin_nested():
            return list(db.scalars(stmt).all())
    except DBAPIError as exc:
        logger.warning("pg_trgm search failed (%s): using the Python fallback", type(exc).__name__)
        _trigram_support[str(db.get_bind().engine.url)] = False
        return None


class NameMatcher:
    """Scores product names against one query with difflib.

    The query is analysed once and every run of words only once: names in a catalog repeat the
    same words, and this runs for an anonymous request over up to MAX_FUZZY_CANDIDATES names.
    """

    def __init__(self, query: str) -> None:
        words = _WORD.findall(query.lower())
        self._width = max(1, len(words))
        self._matcher = SequenceMatcher(None, autojunk=False)
        self._matcher.set_seq2(" ".join(words))
        self._scores: dict[str, float] = {}

    def _score(self, run: str) -> float:
        if not run:
            return 0.0  # a name without letters or digits
        score = self._scores.get(run)
        if score is None:
            self._matcher.set_seq1(run)
            # The quick ratios are cheap upper bounds: most runs are not even close.
            close = (
                self._matcher.real_quick_ratio() >= DIFFLIB_CUTOFF
                and self._matcher.quick_ratio() >= DIFFLIB_CUTOFF
            )
            score = self._matcher.ratio() if close else 0.0
            self._scores[run] = score
        return score

    def similarity(self, name: str) -> float:
        """difflib ratio (0..1) between the query and the closest run of words in ``name``;
        anything that cannot reach DIFFLIB_CUTOFF counts as 0.

        Both are compared as lower-case words, so "наушнки" is close to "Беспроводные наушники".
        """
        words = _WORD.findall(name.lower())
        # Runs of as many words as the query has, and of one more ("nova pro" ~ "nova x pro").
        runs = {
            " ".join(words[start : start + size])
            for size in (self._width, self._width + 1)
            for start in range(max(1, len(words) - size + 1))
        }
        return max(map(self._score, runs))


def _difflib_products(db: Session, queries: Sequence[str], limit: int) -> list[Product]:
    rows = db.execute(
        select(Product.id, Product.name, Product.name_en)
        .where(Product.is_active.is_(True))
        .order_by(Product.id)
        .limit(MAX_FUZZY_CANDIDATES)
    ).all()
    matchers = [NameMatcher(query) for query in queries]
    scored: list[tuple[float, int]] = []
    for product_id, *names in rows:
        score = max(matcher.similarity(name) for matcher in matchers for name in names if name)
        if score >= DIFFLIB_CUTOFF:
            scored.append((-score, product_id))
    best_ids = [product_id for _, product_id in sorted(scored)[:limit]]
    if not best_ids:
        return []
    found = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(best_ids)))}
    return [found[product_id] for product_id in best_ids if product_id in found]


def _fuzzy_products(db: Session, queries: Sequence[str], limit: int) -> list[Product]:
    queries = [query.lower() for query in queries if len(query) >= MIN_FUZZY_LENGTH]
    if not queries:
        return []
    if trigram_available(db):
        found = _trigram_products(db, queries, limit)
        if found:
            return found
    return _difflib_products(db, queries, limit)


# ---------- the endpoint ----------


def _result(
    products: Sequence[Product], categories: Sequence[Category], did_you_mean: str | None
) -> SearchSuggestions:
    return SearchSuggestions(
        products=[ProductSuggestion.model_validate(product) for product in products],
        categories=[CategoryShort.model_validate(category) for category in categories],
        did_you_mean=did_you_mean,
    )


def suggest(db: Session, q: str, *, limit: int, lang: Lang = Lang.RU) -> SearchSuggestions:
    """Suggestions for the search box (see the module docstring)."""
    query = " ".join(q.split())
    if not query:
        return _result([], [], None)

    products = _find_products(db, query, limit)
    categories = _find_categories(db, query, limit)
    if products:
        return _result(products, categories, None)

    converted = convert_layout(query)
    if converted is not None:
        products = _find_products(db, converted, limit)
        converted_categories = _find_categories(db, converted, limit)
        # A category that matches as typed means the layout was right: only products count then.
        if products or (converted_categories and not categories):
            return _result(products, categories or converted_categories, converted)

    fuzzy = _fuzzy_products(db, [query] if converted is None else [query, converted], limit)
    if not fuzzy:
        return _result([], categories, None)
    best = fuzzy[0]
    return _result(fuzzy, categories, (lang is Lang.EN and best.name_en) or best.name)
