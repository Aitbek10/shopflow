/**
 * Pure logic of the admin product form: values <-> API payloads, client-side validation
 * (same limits as the backend schemas) and "only changed fields" PATCH payloads.
 */
import type { ProductCreate, ProductRead, ProductUpdate } from '../../../api/types';
import { toNumber } from '../../../lib/format';
import { isValidSlug, slugify } from '../../../lib/slugify';

export const PRODUCT_NAME_MAX = 200;
export const PRODUCT_SLUG_MAX = 220;
export const IMAGE_URL_MAX = 500;
export const MAX_INT32 = 2_147_483_647;
/** Backend: Decimal(max_digits=10, decimal_places=2) -> at most 8 digits before the point. */
const PRICE_MAX_INTEGER_DIGITS = 8;

export interface ProductFormValues {
  name: string;
  slug: string;
  /** Category id as a string; "" = no category. */
  categoryId: string;
  price: string;
  stock: string;
  isActive: boolean;
  imageUrl: string;
  description: string;
}

export type ProductField = keyof ProductFormValues;
export type ProductFormErrors = Partial<Record<ProductField, string>>;

/** Field order in the form (used to focus the first invalid control). */
export const PRODUCT_FIELD_ORDER: readonly ProductField[] = [
  'name',
  'slug',
  'categoryId',
  'description',
  'price',
  'stock',
  'isActive',
  'imageUrl',
];

/** Backend field name (422 `loc`) -> form field. */
export const PRODUCT_API_FIELDS: Readonly<Record<string, ProductField>> = {
  name: 'name',
  slug: 'slug',
  category_id: 'categoryId',
  description: 'description',
  price: 'price',
  stock: 'stock',
  is_active: 'isActive',
  image_url: 'imageUrl',
};

/** Known plain error details -> form field. */
export const PRODUCT_API_DETAILS: Readonly<Record<string, ProductField>> = {
  'Product with this slug already exists': 'slug',
  'Category not found': 'categoryId',
};

export const EMPTY_PRODUCT_VALUES: ProductFormValues = {
  name: '',
  slug: '',
  categoryId: '',
  price: '',
  stock: '0',
  isActive: true,
  imageUrl: '',
  description: '',
};

/** "24990.00" -> "24990", "1290.50" -> "1290.50" (for the price input). */
export function priceToInput(price: string | number): string {
  const n = toNumber(price);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function productToValues(product: ProductRead): ProductFormValues {
  return {
    name: product.name,
    slug: product.slug,
    categoryId: product.category_id ? String(product.category_id) : '',
    price: priceToInput(product.price),
    stock: String(product.stock),
    isActive: product.is_active,
    imageUrl: product.image_url ?? '',
    description: product.description ?? '',
  };
}

export function productSlug(name: string): string {
  return slugify(name, PRODUCT_SLUG_MAX);
}

type PriceResult = { value: string; error?: undefined } | { value?: undefined; error: string };

/** "1 290,5" -> "1290.50". Accepts a comma or a dot, max 2 decimals, >= 0. */
export function parsePrice(input: string): PriceResult {
  const compact = input.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!compact) return { error: 'Укажите цену.' };
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(compact);
  if (!match) {
    if (/^-/.test(compact)) return { error: 'Цена не может быть отрицательной.' };
    if (/^\d+\.\d{3,}$/.test(compact)) return { error: 'Не более 2 знаков после запятой.' };
    return { error: 'Введите цену числом, например 1990 или 1990,50.' };
  }
  const integer = match[1].replace(/^0+(?=\d)/, '');
  if (integer.length > PRICE_MAX_INTEGER_DIGITS) return { error: 'Слишком большая цена.' };
  const fraction = (match[2] ?? '').padEnd(2, '0');
  return { value: `${integer}.${fraction}` };
}

type StockResult = { value: number; error?: undefined } | { value?: undefined; error: string };

export function parseStock(input: string): StockResult {
  const text = input.trim();
  if (!text) return { error: 'Укажите количество на складе.' };
  if (!/^\d+$/.test(text)) return { error: 'Введите целое неотрицательное число.' };
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value > MAX_INT32) return { error: 'Слишком большое число.' };
  return { value };
}

/**
 * Image URL: absolute https (the CSP allows only https images) or a same-origin path
 * ("/images/x.png"; not "//host" or "/\\host"). Same rule as the backend.
 */
export function validateImageUrl(input: string): string | null {
  const url = input.trim();
  if (!url) return null;
  if (url.length > IMAGE_URL_MAX) return `Не более ${IMAGE_URL_MAX} символов.`;
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f]/.test(url)) return 'Ссылка не должна содержать пробелов.';
  if (url.startsWith('/')) {
    return url.startsWith('//') || url.startsWith('/\\') ? 'Некорректный путь: используйте один символ «/» в начале.' : null;
  }
  if (/^https:\/\//i.test(url)) {
    try {
      new URL(url);
      return null;
    } catch {
      return 'Некорректная ссылка.';
    }
  }
  if (/^http:\/\//i.test(url)) return 'Используйте https://: ссылки http:// не показываются на сайте.';
  return 'Ссылка должна начинаться с https:// или / (путь на этом сайте).';
}

/** Usable preview URL or null. */
export function previewImageUrl(input: string): string | null {
  const url = input.trim();
  return url && validateImageUrl(url) === null ? url : null;
}

export function validateSlug(slug: string, max: number): string | null {
  const value = slug.trim();
  if (!value) return 'Укажите slug — адрес страницы на витрине.';
  if (value.length > max) return `Не более ${max} символов.`;
  if (!isValidSlug(value)) {
    return 'Только строчные латинские буквы, цифры и одиночные дефисы (например, my-product-1).';
  }
  return null;
}

export function validateProduct(values: ProductFormValues): ProductFormErrors {
  const errors: ProductFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Введите название товара.';
  else if (name.length > PRODUCT_NAME_MAX) errors.name = `Не более ${PRODUCT_NAME_MAX} символов.`;

  const slugError = validateSlug(values.slug, PRODUCT_SLUG_MAX);
  if (slugError) errors.slug = slugError;

  const price = parsePrice(values.price);
  if (price.error) errors.price = price.error;

  const stock = parseStock(values.stock);
  if (stock.error) errors.stock = stock.error;

  const imageError = validateImageUrl(values.imageUrl);
  if (imageError) errors.imageUrl = imageError;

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
    slug: values.slug.trim(),
    description: textOrNull(values.description),
    price: price.value,
    stock: stock.value,
    is_active: values.isActive,
    image_url: textOrNull(values.imageUrl),
    category_id: values.categoryId ? Number(values.categoryId) : null,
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
  if (next.slug !== initial.slug) patch.slug = next.slug;
  if ((next.category_id ?? null) !== (initial.category_id ?? null)) patch.category_id = next.category_id;
  if (next.description !== textOrNull(initial.description)) patch.description = next.description;
  if (cents(next.price) !== cents(initial.price)) patch.price = next.price;
  if (next.stock !== initial.stock) patch.stock = next.stock;
  if (next.is_active !== initial.is_active) patch.is_active = next.is_active;
  if (next.image_url !== textOrNull(initial.image_url)) patch.image_url = next.image_url;
  return patch;
}

/** True when the form differs from its starting point (for the "unsaved changes" guard). */
export function isProductDirty(values: ProductFormValues, initial: ProductFormValues): boolean {
  return (Object.keys(initial) as ProductField[]).some((key) => values[key] !== initial[key]);
}
