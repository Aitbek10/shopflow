import type { CategoryCreate, CategoryRead, CategoryUpdate } from '../../../api/types';
import { msg, type Message } from '../../../i18n/admin';
import { slugify } from '../../../lib/slugify';
import { validateSlug } from './productFormModel';

export const CATEGORY_NAME_MAX = 120;
export const CATEGORY_SLUG_MAX = 140;

export interface CategoryFormValues {
  name: string;
  nameEn: string;
  slug: string;
  description: string;
  descriptionEn: string;
}

export type CategoryField = keyof CategoryFormValues;
export type CategoryFormErrors = Partial<Record<CategoryField, Message>>;

export const CATEGORY_FIELD_ORDER: readonly CategoryField[] = [
  'name',
  'nameEn',
  'slug',
  'description',
  'descriptionEn',
];

export const CATEGORY_API_FIELDS: Readonly<Record<string, CategoryField>> = {
  name: 'name',
  name_en: 'nameEn',
  slug: 'slug',
  description: 'description',
  description_en: 'descriptionEn',
};

export const CATEGORY_API_DETAILS: Readonly<Record<string, CategoryField>> = {
  'Category with this name already exists': 'name',
  'Category with this slug already exists': 'slug',
};

export const EMPTY_CATEGORY_VALUES: CategoryFormValues = {
  name: '',
  nameEn: '',
  slug: '',
  description: '',
  descriptionEn: '',
};

export function categoryToValues(category: CategoryRead): CategoryFormValues {
  return {
    name: category.name,
    nameEn: category.name_en ?? '',
    slug: category.slug,
    description: category.description ?? '',
    descriptionEn: category.description_en ?? '',
  };
}

export function categorySlug(name: string): string {
  return slugify(name, CATEGORY_SLUG_MAX);
}

export function validateCategory(values: CategoryFormValues): CategoryFormErrors {
  const errors: CategoryFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = msg('adminCategories.nameRequired');
  else if (name.length > CATEGORY_NAME_MAX) errors.name = msg('validation.maxChars', { max: CATEGORY_NAME_MAX });
  if (values.nameEn.trim().length > CATEGORY_NAME_MAX)
    errors.nameEn = msg('validation.maxChars', { max: CATEGORY_NAME_MAX });
  const slugError = validateSlug(values.slug, CATEGORY_SLUG_MAX);
  if (slugError) errors.slug = slugError;
  return errors;
}

function textOrNull(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return text ? text : null;
}

export function buildCategoryCreate(values: CategoryFormValues): CategoryCreate {
  return {
    name: values.name.trim(),
    name_en: textOrNull(values.nameEn),
    slug: values.slug.trim(),
    description: textOrNull(values.description),
    description_en: textOrNull(values.descriptionEn),
  };
}

/** PATCH body with only the changed fields. */
export function buildCategoryUpdate(values: CategoryFormValues, initial: CategoryRead): CategoryUpdate {
  const next = buildCategoryCreate(values);
  const patch: CategoryUpdate = {};
  if (next.name !== initial.name) patch.name = next.name;
  if (next.name_en !== textOrNull(initial.name_en)) patch.name_en = next.name_en;
  if (next.slug !== initial.slug) patch.slug = next.slug;
  if ((next.description ?? null) !== textOrNull(initial.description)) patch.description = next.description;
  if (next.description_en !== textOrNull(initial.description_en)) patch.description_en = next.description_en;
  return patch;
}
