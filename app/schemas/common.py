from enum import StrEnum
from typing import Annotated, Any, Generic, TypeVar

from pydantic import AfterValidator, BaseModel, Field, field_validator

SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"

# Ids and stock are 32-bit integer columns: larger values could never match a row and make
# PostgreSQL fail with "integer out of range", so they are rejected up front (422).
MAX_INT32 = 2**31 - 1
# Pagination offsets above this make the database skip huge numbers of rows; use filters instead.
MAX_OFFSET = 100_000


def reject_nul(value: Any) -> Any:
    """PostgreSQL text cannot contain NUL characters: refuse them instead of failing with 500."""
    if isinstance(value, str) and "\x00" in value:
        raise ValueError("must not contain NUL (\\u0000) characters")
    return value


def blank_to_none(value: str | None) -> str | None:
    """Optional texts: surrounding spaces do not count, and an empty text is no text."""
    return (value.strip() or None) if value is not None else None


class Lang(StrEnum):
    """Languages of the storefront. Russian is the main one: every product has a Russian name."""

    RU = "ru"
    EN = "en"


NulFreeStr = Annotated[str, AfterValidator(reject_nul)]
DbId = Annotated[int, Field(ge=1, le=MAX_INT32)]


class InputModel(BaseModel):
    """Base class for request bodies: no string field may contain a NUL character."""

    @field_validator("*", mode="after")
    @classmethod
    def _no_nul_characters(cls, value: Any) -> Any:
        return reject_nul(value)


T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    """Paginated list response."""

    items: list[T]
    total: int
    limit: int
    offset: int


class Message(BaseModel):
    detail: str
