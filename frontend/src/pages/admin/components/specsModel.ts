/**
 * Pure logic of the product specifications editor: rows <-> API `specs`, client-side validation
 * with the backend limits (name 1..60, value 1..200 characters, at most 30 rows, names unique
 * ignoring case and spacing) and reordering.
 */
import {
  PRODUCT_SPECS_MAX,
  PRODUCT_SPEC_NAME_MAX,
  PRODUCT_SPEC_VALUE_MAX,
  type ProductSpec,
} from '../../../api/types';
import { msg, type Message } from '../../../i18n/admin';
import { specNameKey } from '../../../lib/specs';

export interface SpecRowValue {
  /** Stable React key of the row (not sent to the API). */
  key: string;
  name: string;
  value: string;
}

export interface SpecRowErrors {
  name?: Message;
  value?: Message;
}

export interface SpecsValidation {
  /** Errors per row, aligned with the rows. */
  rows: SpecRowErrors[];
  /** Error of the list as a whole (too many rows). */
  list?: Message;
  valid: boolean;
}

let keySeq = 0;

export function newSpecRow(name = '', value = ''): SpecRowValue {
  keySeq += 1;
  return { key: `spec-${keySeq}`, name, value };
}

export function specsToRows(specs: readonly ProductSpec[] | undefined): SpecRowValue[] {
  return (specs ?? []).map((spec) => newSpecRow(spec.name, spec.value));
}

/** Length in characters as the backend counts them (code points, not UTF-16 units). */
function charLength(text: string): number {
  return [...text].length;
}

/** A row the user left completely blank is ignored (not an error, not sent). */
export function isBlankRow(row: Pick<SpecRowValue, 'name' | 'value'>): boolean {
  return row.name.trim() === '' && row.value.trim() === '';
}

export function validateSpecs(rows: readonly SpecRowValue[]): SpecsValidation {
  const seen = new Map<string, number>();
  const rowErrors: SpecRowErrors[] = rows.map((row, index) => {
    if (isBlankRow(row)) return {};
    const errors: SpecRowErrors = {};
    const name = row.name.trim();
    const value = row.value.trim();
    if (!name) errors.name = msg('adminProducts.specNameRequired');
    else if (charLength(name) > PRODUCT_SPEC_NAME_MAX) {
      errors.name = msg('validation.maxChars', { max: PRODUCT_SPEC_NAME_MAX });
    } else {
      const key = specNameKey(name);
      const first = seen.get(key);
      if (first !== undefined) errors.name = msg('adminProducts.specNameTaken', { row: first + 1 });
      else seen.set(key, index);
    }
    if (!value) errors.value = msg('adminProducts.specValueRequired');
    else if (charLength(value) > PRODUCT_SPEC_VALUE_MAX) {
      errors.value = msg('validation.maxChars', { max: PRODUCT_SPEC_VALUE_MAX });
    }
    return errors;
  });
  const filled = rows.filter((row) => !isBlankRow(row)).length;
  const list =
    filled > PRODUCT_SPECS_MAX ? msg('adminProducts.specsTooMany', { max: PRODUCT_SPECS_MAX }) : undefined;
  const valid = !list && rowErrors.every((e) => !e.name && !e.value);
  return { rows: rowErrors, list, valid };
}

/** API value: trimmed, blank rows dropped, order kept. */
export function rowsToSpecs(rows: readonly SpecRowValue[]): ProductSpec[] {
  return rows.filter((row) => !isBlankRow(row)).map((row) => ({ name: row.name.trim(), value: row.value.trim() }));
}

export function specsEqual(a: readonly ProductSpec[], b: readonly ProductSpec[]): boolean {
  return a.length === b.length && a.every((spec, i) => spec.name === b[i].name && spec.value === b[i].value);
}

/** Moves the row at `index` by `delta` (-1 up, +1 down); out-of-range moves change nothing. */
export function moveSpecRow<T>(rows: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= rows.length || target < 0 || target >= rows.length) return [...rows];
  const next = [...rows];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Element id of a spec input (for labels and focusing the first invalid one). */
export function specInputId(rowKey: string, part: 'name' | 'value'): string {
  return `product-${rowKey}-${part}`;
}

/** id of the first invalid spec input, or null. */
export function firstInvalidSpecInput(rows: readonly SpecRowValue[], validation: SpecsValidation): string | null {
  for (let i = 0; i < rows.length; i += 1) {
    const errors = validation.rows[i];
    if (errors?.name) return specInputId(rows[i].key, 'name');
    if (errors?.value) return specInputId(rows[i].key, 'value');
  }
  return null;
}
