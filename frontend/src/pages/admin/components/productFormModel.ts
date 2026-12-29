/**
 * Pure logic of the admin product form: values <-> API payloads, client-side validation
 * (same limits as the backend schemas) and "only changed fields" PATCH payloads.
 * Validators return translatable messages: the form keeps them and renders tm(error).
 */
import type { ProductCreate, ProductRead, ProductUpdate } from '../../../api/types';
import { msg, type Message } from '../../../i18n/admin';
import { toNumber } from '../../../lib/format';
import { isValidSlug, slugify } from '../../../lib/slugify';
import { rowsToSpecs, specsEqual, specsToRows, validateSpecs, type SpecRowValue } from './specsModel';

export const PRODUCT_NAME_MAX = 200;
export const PRODUCT_SLUG_MAX = 220;
export const IMAGE_URL_MAX = 500;
export const MAX_INT32 = 2_147_483_647;
/** Backend: Decimal(max_digits=10, decimal_places=2) -> at most 8 digits before the point. */
const PRICE_MAX_INTEGER_DIGITS = 8;

export interface ProductFormValues {
  name: string;
  nameEn: string;
  slug: string;
  /** Category id as a string; "" = no category. */
  categoryId: string;
  price: string;
  stock: string;
  isActive: boolean;
  imageUrl: string;
  description: string;
  descriptionEn: string;
  /** Specifications editor rows (blank rows are ignored). */
  specs: SpecRowValue[];
}

export type ProductField = keyof ProductFormValues;
export type ProductFormErrors = Partial<Record<ProductField, Message>>;

/** Field order in the form (used to focus the first invalid control). */
export const PRODUCT_FIELD_ORDER: readonly ProductField[] = [
  'name',
  'nameEn',
  'slug',
  'categoryId',
  'description',
  'descriptionEn',
  'price',
  'stock',
  'isActive',
  'imageUrl',
  'specs',
];

/** Backend field name (422 `loc`) -> form field. */
export const PRODUCT_API_FIELDS: Readonly<Record<string, ProductField>> = {
  name: 'name',
  name_en: 'nameEn',
  slug: 'slug',
  category_id: 'categoryId',
  description: 'description',
  description_en: 'descriptionEn',
  price: 'price',
  stock: 'stock',
  is_active: 'isActive',
  image_url: 'imageUrl',
  specs: 'specs',
};

/** Known plain error details -> form field. */
export const PRODUCT_API_DETAILS: Readonly<Record<string, ProductField>> = {
  'Product with this slug already exists': 'slug',
  'Category not found': 'categoryId',
};

export const EMPTY_PRODUCT_VALUES: ProductFormValues = {
  name: '',
  nameEn: '',
  slug: '',
  categoryId: '',
  price: '',
  stock: '0',
  isActive: true,
  imageUrl: '',
  description: '',
  descriptionEn: '',
  specs: [],
};

/** "24990.00" -> "24990", "1290.50" -> "1290.50" (for the price input). */
export function priceToInput(price: string | number): string {
  const n = toNumber(price);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function productToValues(product: ProductRead): ProductFormValues {
  return {
    name: product.name,
    nameEn: product.name_en ?? '',
    slug: product.slug,
    categoryId: product.category_id ? String(product.category_id) : '',
    price: priceToInput(product.price),
    stock: String(product.stock),
    isActive: product.is_active,
    imageUrl: product.image_url ?? '',
    description: product.description ?? '',
    descriptionEn: product.description_en ?? '',
    specs: specsToRows(product.specs),
  };
}

export function productSlug(name: string): string {
  return slugify(name, PRODUCT_SLUG_MAX);
}

type PriceResult = { value: string; error?: undefined } | { value?: undefined; error: Message };

/** "1 290,5" -> "1290.50". Accepts a comma or a dot, max 2 decimals, >= 0. */
export function parsePrice(input: string): PriceResult {
  const compact = input.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!compact) return { error: msg('adminProducts.priceRequired') };
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(compact);
  if (!match) {
    if (/^-/.test(compact)) return { error: msg('adminProducts.priceNegative') };
    if (/^\d+\.\d{3,}$/.test(compact)) return { error: msg('admin.tooManyDecimals') };
    return { error: msg('adminProducts.priceFormat') };
  }
  const integer = match[1].replace(/^0+(?=\d)/, '');
  if (integer.length > PRICE_MAX_INTEGER_DIGITS) return { error: msg('adminProducts.priceTooBig') };
  const fraction = (match[2] ?? '').padEnd(2, '0');
  return { value: `${integer}.${fraction}` };
}

type StockResult = { value: number; error?: undefined } | { value?: undefined; error: Message };

export function parseStock(input: string): StockResult {
  const text = input.trim();
  if (!text) return { error: msg('adminProducts.stockRequired') };
  if (!/^\d+$/.test(text)) return { error: msg('adminProducts.stockFormat') };
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value > MAX_INT32) return { error: msg('errors.fieldTooBig') };
  return { value };
}

/**
 * Image URL: absolute https (the CSP allows only https images) or a same-origin path
 * ("/images/x.png"; not "//host" or "/\\host"). Same rule as the backend.
 */
export function validateImageUrl(input: string): Message | null {
  const url = input.trim();
  if (!url) return null;
  if (url.length > IMAGE_URL_MAX) return msg('validation.maxChars', { max: IMAGE_URL_MAX });
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f]/.test(url)) return msg('adminProducts.urlSpaces');
  if (url.startsWith('/')) {
    return url.startsWith('//') || url.startsWith('/\\') ? msg('adminProducts.urlPath') : null;
  }
  if (/^https:\/\//i.test(url)) {
    try {
      new URL(url);
      return null;
    } catch {
      return msg('adminProducts.urlInvalid');
    }
  }
  if (/^http:\/\//i.test(url)) return msg('adminProducts.urlHttp');
  return msg('adminProducts.urlScheme');
}

/** Usable preview URL or null. */
export function previewImageUrl(input: string): string | null {
  const url = input.trim();
  return url && validateImageUrl(url) === null ? url : null;
}

export function validateSlug(slug: string, max: number): Message | null {
  const value = slug.trim();
  if (!value) return msg('admin.slugRequired');
  if (value.length > max) return msg('validation.maxChars', { max });
  if (!isValidSlug(value)) return msg('admin.slugFormat');
  return null;
}

export function validateProduct(values: ProductFormValues): ProductFormErrors {
  const errors: ProductFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = msg('adminProducts.nameRequired');
  else if (name.length > PRODUCT_NAME_MAX) errors.name = msg('validation.maxChars', { max: PRODUCT_NAME_MAX });
  if (values.nameEn.trim().length > PRODUCT_NAME_MAX)
    errors.nameEn = msg('validation.maxChars', { max: PRODUCT_NAME_MAX });

  const slugError = validateSlug(values.slug, PRODUCT_SLUG_MAX);
  if (slugError) errors.slug = slugError;

  const price = parsePrice(values.price);
  if (price.error) errors.price = price.error;

  const stock = parseStock(values.stock);
  if (stock.error) errors.stock = stock.error;

  const imageError = validateImageUrl(values.imageUrl);
  if (imageError) errors.imageUrl = imageError;

  const specs = validateSpecs(values.specs);
  if (!specs.valid) errors.specs = specs.list ?? msg('adminProducts.specsInvalid');

  return errors;
}

function textOrNull(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return text ? text : null;
}

/** POST /products body (call after validateProduct passed). */
export function buildCreatePayload(values: ProductFormValues): ProductCreate {
  const price = parsePrice(values.price);
  const stock = parseStock(values.stock);
  if (price.error !== undefined || stock.error !== undefined) {
    throw new Error('buildCreatePayload: invalid values');
  }
  return {
    name: values.name.trim(),
    name_en: textOrNull(values.nameEn),
    slug: values.slug.trim(),
    description: textOrNull(values.description),
    description_en: textOrNull(values.descriptionEn),
    price: price.value,
    stock: stock.value,
    is_active: values.isActive,
    image_url: textOrNull(values.imageUrl),
    category_id: values.categoryId ? Number(values.categoryId) : null,
    specs: rowsToSpecs(values.specs),
  };
}

function cents(value: string | number): number {
  return Math.round(toNumber(value) * 100);
}

/** PATCH /products/{id} body with ONLY the fields that differ from `initial`. */
export function buildUpdatePayload(values: ProductFormValues, initial: ProductRead): ProductUpdate {
  const next = buildCreatePayload(values);
  const patch: ProductUpdate = {};
  if (next.name !== initial.name) patch.name = next.name;
  if (next.name_en !== textOrNull(initial.name_en)) patch.name_en = next.name_en;
  if (next.slug !== initial.slug) patch.slug = next.slug;
  if ((next.category_id ?? null) !== (initial.category_id ?? null)) patch.category_id = next.category_id;
  if (next.description !== textOrNull(initial.description)) patch.description = next.description;
  if (next.description_en !== textOrNull(initial.description_en)) patch.description_en = next.description_en;
  if (cents(next.price) !== cents(initial.price)) patch.price = next.price;
  if (next.stock !== initial.stock) patch.stock = next.stock;
  if (next.is_active !== initial.is_active) patch.is_active = next.is_active;
  if (next.image_url !== textOrNull(initial.image_url)) patch.image_url = next.image_url;
  // PATCH replaces the whole list: send it only when it changed (order included).
  const specs = next.specs ?? [];
  if (!specsEqual(specs, initial.specs ?? [])) patch.specs = specs;
  return patch;
}

/** True when the form differs from its starting point (for the "unsaved changes" guard). */
export function isProductDirty(values: ProductFormValues, initial: ProductFormValues): boolean {
  return (Object.keys(initial) as ProductField[]).some((key) =>
    key === 'specs' ? !specsEqual(rowsToSpecs(values.specs), rowsToSpecs(initial.specs)) : values[key] !== initial[key],
  );
}
