"""Reusable, bounded path/query parameter types.

Out-of-range integers and NUL characters are rejected with 422 before they reach the database
(on PostgreSQL they would otherwise fail with DataError, i.e. a 500).
"""

from typing import Annotated

from fastapi import Path, Query
from pydantic import AfterValidator

from app.schemas.common import MAX_INT32, MAX_OFFSET, reject_nul

IdPath = Annotated[int, Path(ge=1, le=MAX_INT32)]
SlugPath = Annotated[str, Path(max_length=220), AfterValidator(reject_nul)]
IdQuery = Annotated[int | None, Query(ge=1, le=MAX_INT32)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=MAX_OFFSET)]
