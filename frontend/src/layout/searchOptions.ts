import type { CategoryShort, ProductSuggestion, SearchSuggestions } from '../api/types';

/** One option of the header search listbox (flattened in display order for keyboard navigation). */
export type SearchOption =
  | { kind: 'fix'; id: string; text: string }
  | { kind: 'product'; id: string; product: ProductSuggestion }
  | { kind: 'category'; id: string; category: CategoryShort }
  | { kind: 'all'; id: string };

/** Search suggestions start from this many characters. */
export const SUGGEST_MIN_CHARS = 2;
export const SUGGEST_LIMIT = 6;
export const SUGGEST_DEBOUNCE_MS = 200;

/**
 * Options in display order: "Возможно, вы искали" (when the backend corrected the query), products,
 * categories and always "Показать все результаты" last.
 */
export function buildSearchOptions(baseId: string, data: SearchSuggestions | undefined): SearchOption[] {
  const options: SearchOption[] = [];
  const fix = data?.did_you_mean?.trim();
  if (fix) options.push({ kind: 'fix', id: `${baseId}-fix`, text: fix });
  for (const product of data?.products ?? []) {
    options.push({ kind: 'product', id: `${baseId}-product-${product.id}`, product });
  }
  for (const category of data?.categories ?? []) {
    options.push({ kind: 'category', id: `${baseId}-category-${category.id}`, category });
  }
  options.push({ kind: 'all', id: `${baseId}-all` });
  return options;
}

/** Next active index for ArrowUp/ArrowDown/Home/End (wraps around; -1 = nothing active). */
export function moveActiveIndex(
  current: number,
  count: number,
  key: 'ArrowDown' | 'ArrowUp' | 'Home' | 'End',
): number {
  if (count === 0) return -1;
  switch (key) {
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    case 'ArrowDown':
      return current < 0 || current >= count - 1 ? 0 : current + 1;
    case 'ArrowUp':
      return current <= 0 ? count - 1 : current - 1;
  }
}
