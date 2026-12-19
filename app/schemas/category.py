from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import SLUG_PATTERN, InputModel


class CategoryBase(InputModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=1, max_length=140, pattern=SLUG_PATTERN)
    description: str | None = None


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    slug: str | None = Field(default=None, min_length=1, max_length=140, pattern=SLUG_PATTERN)
    description: str | None = None


class CategoryShort(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str


class CategoryRead(CategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
