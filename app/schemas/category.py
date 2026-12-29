from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import SLUG_PATTERN, InputModel, blank_to_none


class CategoryBase(InputModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=1, max_length=140, pattern=SLUG_PATTERN)
    description: str | None = None
    # English texts of the storefront; null: the main ones are shown.
    name_en: str | None = Field(default=None, max_length=120)
    description_en: str | None = None


class CategoryCreate(CategoryBase):
    _clean_translations = field_validator("name_en", "description_en")(blank_to_none)


class CategoryUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    slug: str | None = Field(default=None, min_length=1, max_length=140, pattern=SLUG_PATTERN)
    description: str | None = None
    name_en: str | None = Field(default=None, max_length=120)
    description_en: str | None = None

    _clean_translations = field_validator("name_en", "description_en")(blank_to_none)


class CategoryShort(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    name_en: str | None = None
    slug: str


class CategoryRead(CategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
