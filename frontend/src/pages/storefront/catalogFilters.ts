/**
 * Catalog filters <-> URL search params (the contract lives in src/lib/catalogUrl.ts):
 *   /catalog?q=&category=<slug>&min_price=&max_price=&in_stock=1&sort=&page=N
 * Pure functions, unit-tested in catalogFilters.test.ts.
 */
import { PRODUCT_SORTS, type ProductListParams, type ProductSort } from '../../api/types';
import { LOCALES, msg, translate, type Lang, type Message, type PlainKey } from '../../i18n';
import { catalogUrl } from '../../lib/catalogUrl';
import { currencyCode, formatMoney } from '../../lib/format';
import { pageToOffset, parsePage } from '../../lib/pagination';

export const CATALOG_PAGE_SIZE = 12;

/** Backend limit for the `q` query parameter. */
export const SEARCH_MAX_LENGTH = 200;

export interface CatalogFilters {
  /** Trimmed search text ('' = none). */
  q: string;
  /** Category slug or null. */
  category: string | null;
  /** Normalized decimal string ("1500" / "1500.5") or '' when not set / invalid. */
  minPrice: string;
  maxPrice: string;
  inStock: boolean;
  sort: ProductSort;
  /** 1-based. */
  page: number;
}

export const DEFAULT_FILTERS: CatalogFilters = {
  q: '',
  category: null,
  minPrice: '',
  maxPrice: '',
  inStock: false,
  sort: 'newest',
  page: 1,
};

export const SORT_OPTIONS: { value: ProductSort; labelKey: PlainKey }[] = [
  { value: 'newest', labelKey: 'catalog.sortNewest' },
  { value: 'price_asc', labelKey: 'catalog.sortPriceAsc' },
  { value: 'price_desc', labelKey: 'catalog.sortPriceDesc' },
  { value: 'name', labelKey: 'catalog.sortName' },
  { value: 'rating', labelKey: 'catalog.sortRating' },
];

export const PRICE_RANGE_ERROR = msg('errors.priceRange');
export const PRICE_FORMAT_ERROR = msg('catalog.priceFormat');

/** Currency sign for price inputs ("₽" for RUB). */
export const CURRENCY_SIGN: string = (() => {
  const code = currencyCode ?? 'RUB';
  try {
    const parts = new Intl.NumberFormat(LOCALES.ru, { style: 'currency', currency: code }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? code;
  } catch {
    return code;
  }
})();

const PRICE_RE = /^\d{1,10}(?:\.\d{1,2})?$/;

/**
 * Normalizes a user/URL price: strips spaces, accepts "," as decimal separator, drops trailing zeros.
 * Returns '' for an empty value and null when the value is not a valid non-negative amount.
 */
export function normalizePrice(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return '';
  const compact = raw.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (compact === '') return '';
  if (!PRICE_RE.test(compact)) return null;
  const [int, frac = ''] = compact.split('.');
  const intPart = int.replace(/^0+(?=\d)/, '');
  const fracPart = frac.replace(/0+$/, '');
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

/** Inline validation of the price range (null = OK). Both values must already be normalized. */
export function priceRangeError(minPrice: string, maxPrice: string): Message | null {
  if (minPrice === '' || maxPrice === '') return null;
  return Number(minPrice) > Number(maxPrice) ? PRICE_RANGE_ERROR : null;
}

function isSort(value: string | null): value is ProductSort {
  return value !== null && (PRODUCT_SORTS as readonly string[]).includes(value);
}

/** URL search params -> filters (invalid values fall back to defaults). */
export function parseCatalogParams(params: URLSearchParams): CatalogFilters {
  const q = (params.get('q') ?? '').trim().slice(0, SEARCH_MAX_LENGTH);
  const category = (params.get('category') ?? '').trim() || null;
  const inStockRaw = params.get('in_stock');
  const sort = params.get('sort');
  return {
    q,
    category,
    minPrice: normalizePrice(params.get('min_price')) ?? '',
    maxPrice: normalizePrice(params.get('max_price')) ?? '',
    inStock: inStockRaw === '1' || inStockRaw === 'true',
    sort: isSort(sort) ? sort : 'newest',
    page: parsePage(params.get('page')),
  };
}

/** Filters -> canonical catalog URL (defaults are omitted). */
export function catalogFiltersUrl(filters: CatalogFilters): string {
  return catalogUrl({
    q: filters.q,
    category: filters.category,
    min_price: filters.minPrice,
    max_price: filters.maxPrice,
    in_stock: filters.inStock,
    sort: filters.sort,
    page: filters.page,
  });
}

/** Applies a change; any change other than `page` itself resets pagination to the first page. */
export function updateFilters(current: CatalogFilters, patch: Partial<CatalogFilters>): CatalogFilters {
  return { ...current, ...patch, page: patch.page ?? 1 };
}

/** Filters -> GET /products params (page size 12). `lang` matters only for the order of names. */
export function toProductListParams(filters: CatalogFilters, lang: Lang = 'ru'): ProductListParams {
  const params: ProductListParams = {
    sort: filters.sort,
    limit: CATALOG_PAGE_SIZE,
    offset: pageToOffset(filters.page, CATALOG_PAGE_SIZE),
  };
  if (filters.sort === 'name') params.lang = lang;
  if (filters.q) params.q = filters.q;
  if (filters.category) params.category_slug = filters.category;
  if (filters.minPrice) params.min_price = filters.minPrice;
  if (filters.maxPrice) params.max_price = filters.maxPrice;
  if (filters.inStock) params.in_stock = true;
  return params;
}

/** Number of active narrowing filters (category, price, availability) - for the mobile "Filters" button. */
export function activeFilterCount(filters: CatalogFilters): number {
  return (filters.category ? 1 : 0) + (filters.minPrice || filters.maxPrice ? 1 : 0) + (filters.inStock ? 1 : 0);
}

/** True when any filter or search is set (used by "Reset filters"). */
export function hasAnyFilter(filters: CatalogFilters): boolean {
  return activeFilterCount(filters) > 0 || filters.q !== '';
}

/** "от 1 000 ₽", "до 5 000 ₽", "1 000 ₽ – 5 000 ₽" in the current language. */
export function formatPriceRange(minPrice: string, maxPrice: string): string {
  if (minPrice && maxPrice) return `${formatMoney(minPrice)} – ${formatMoney(maxPrice)}`;
  if (minPrice) return translate('catalog.priceFrom', { price: formatMoney(minPrice) });
  if (maxPrice) return translate('catalog.priceTo', { price: formatMoney(maxPrice) });
  return '';
}
