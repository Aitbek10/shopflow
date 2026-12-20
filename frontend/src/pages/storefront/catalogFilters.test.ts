import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  PRICE_RANGE_ERROR,
  activeFilterCount,
  catalogFiltersUrl,
  formatPriceRange,
  normalizePrice,
  parseCatalogParams,
  priceRangeError,
  toProductListParams,
  updateFilters,
} from './catalogFilters';

const parse = (qs: string) => parseCatalogParams(new URLSearchParams(qs));

describe('catalogFilters', () => {
  it('parses every URL param', () => {
    expect(parse('q=%20наушники%20&category=audio&min_price=1000&max_price=5000,5&in_stock=1&sort=price_asc&page=3')).toEqual({
      q: 'наушники',
      category: 'audio',
      minPrice: '1000',
      maxPrice: '5000.5',
      inStock: true,
      sort: 'price_asc',
      page: 3,
    });
  });

  it('falls back to defaults for missing or invalid values', () => {
    expect(parse('')).toEqual(DEFAULT_FILTERS);
    expect(parse('sort=cheap&page=-2&min_price=abc&max_price=1e5&in_stock=yes')).toEqual(DEFAULT_FILTERS);
  });

  it('builds canonical URLs and round-trips', () => {
    const filters = parse('category=laptops&min_price=0&in_stock=true&sort=name&page=2');
    const url = catalogFiltersUrl(filters);
    expect(url).toBe('/catalog?category=laptops&min_price=0&in_stock=1&sort=name&page=2');
    expect(parse(url.split('?')[1])).toEqual(filters);
    expect(catalogFiltersUrl(DEFAULT_FILTERS)).toBe('/catalog');
  });

  it('resets the page on any filter change but not on page change', () => {
    const filters = { ...DEFAULT_FILTERS, page: 4 };
    expect(updateFilters(filters, { inStock: true }).page).toBe(1);
    expect(updateFilters(filters, { page: 2 }).page).toBe(2);
  });

  it('normalizes prices', () => {
    expect(normalizePrice('')).toBe('');
    expect(normalizePrice(null)).toBe('');
    expect(normalizePrice(' 15 000 ')).toBe('15000');
    expect(normalizePrice('1 290,50')).toBe('1290.5');
    expect(normalizePrice('007')).toBe('7');
    expect(normalizePrice('10.00')).toBe('10');
    expect(normalizePrice('-5')).toBeNull();
    expect(normalizePrice('1.234')).toBeNull();
    expect(normalizePrice('abc')).toBeNull();
  });

  it('validates the price range', () => {
    expect(priceRangeError('5000', '1000')).toBe(PRICE_RANGE_ERROR);
    expect(priceRangeError('1000', '1000')).toBeNull();
    expect(priceRangeError('1000', '')).toBeNull();
    expect(priceRangeError('', '10')).toBeNull();
  });

  it('maps filters to API params with page size 12', () => {
    expect(toProductListParams(parse('q=lumi&category=smart-home&min_price=500&max_price=2000&in_stock=1&sort=price_desc&page=3'))).toEqual({
      q: 'lumi',
      category_slug: 'smart-home',
      min_price: '500',
      max_price: '2000',
      in_stock: true,
      sort: 'price_desc',
      limit: 12,
      offset: 24,
    });
    expect(toProductListParams(DEFAULT_FILTERS)).toEqual({ sort: 'newest', limit: 12, offset: 0 });
  });

  it('counts active filters and formats the price range', () => {
    expect(activeFilterCount(parse('q=x'))).toBe(0);
    expect(activeFilterCount(parse('category=audio&max_price=10&in_stock=1'))).toBe(3);
    expect(formatPriceRange('1000', '5000')).toMatch(/^1\s000\s₽ – 5\s000\s₽$/);
    expect(formatPriceRange('1000', '')).toMatch(/^от 1\s000\s₽$/);
    expect(formatPriceRange('', '500')).toMatch(/^до 500\s₽$/);
  });
});

describe('rating sort', () => {
  it('accepts sort=rating from the URL and offers it in the select', async () => {
    const { parseCatalogParams, SORT_OPTIONS, toProductListParams } = await import('./catalogFilters');
    const filters = parseCatalogParams(new URLSearchParams('sort=rating'));
    expect(filters.sort).toBe('rating');
    expect(toProductListParams(filters).sort).toBe('rating');
    expect(SORT_OPTIONS.map((o) => o.value)).toContain('rating');
  });
});
