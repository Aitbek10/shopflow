/**
 * Pure logic of the comparison table: rows of specifications (union of names in first-seen order,
 * matched case-insensitively) and the "only differences" filter.
 */
import type { ProductRead } from '../../api/types';
import type { Lang } from '../../i18n';
import { localSpec } from '../../lib/localized';
import { specNameKey } from '../../lib/specs';

/** Shown in a cell when a product has no such specification. */
export const MISSING_VALUE = '—';

export interface SpecRow {
  /** Normalized name (specNameKey). */
  key: string;
  /** Name as first seen, in the language of the interface. */
  name: string;
  /** One value per product (null when the product does not have this specification). */
  values: (string | null)[];
}

function normalizeValue(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
}

/**
 * Union of the products' specification names in first-seen order, with one value per product.
 * Rows are matched by the main name: a translation may be missing in one of the products.
 */
export function buildSpecRows(products: readonly Pick<ProductRead, 'specs'>[], lang: Lang = 'ru'): SpecRow[] {
  const rows = new Map<string, SpecRow>();
  products.forEach((product, column) => {
    for (const spec of product.specs ?? []) {
      const key = specNameKey(spec.name);
      if (!key) continue;
      const shown = localSpec(spec, lang);
      let row = rows.get(key);
      if (!row) {
        row = { key, name: shown.name.trim(), values: products.map(() => null) };
        rows.set(key, row);
      }
      // Names are unique per product; keep the first value if the data says otherwise.
      if (row.values[column] === null) row.values[column] = shown.value.trim();
    }
  });
  return [...rows.values()];
}

/**
 * True when every product shows the same thing (case-insensitive; a missing value differs from
 * any present one). A single product never "differs".
 */
export function valuesAreSame(values: readonly (string | null)[]): boolean {
  if (values.length <= 1) return true;
  const [first, ...rest] = values.map((v) => (v === null ? null : normalizeValue(v)));
  return rest.every((v) => v === first);
}
