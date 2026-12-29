/**
 * Pure logic of the product specifications editor: rows <-> API `specs`, client-side validation
 * with the backend limits (name 1..60, value 1..200 characters, at most 30 rows, names unique
 * ignoring case and spacing) and reordering.
 */
import { PRODUCT_SPECS_MAX, PRODUCT_SPEC_NAME_MAX, PRODUCT_SPEC_VALUE_MAX, type ProductSpec } from '../../../api/types';
import { msg, type Message } from '../../../i18n/admin';
import { specNameKey } from '../../../lib/specs';

export interface SpecRowValue {
  /** Stable React key of the row (not sent to the API). */
  key: string;
  name: string;
  value: string;
  /** English texts, both optional. */
  nameEn: string;
  valueEn: string;
}

export type SpecPart = 'name' | 'value' | 'nameEn' | 'valueEn';
/** The inputs of a row in display order. */
const SPEC_PARTS: readonly SpecPart[] = ['name', 'value', 'nameEn', 'valueEn'];

export type SpecRowErrors = Partial<Record<SpecPart, Message>>;

export interface SpecsValidation {
  /** Errors per row, aligned with the rows. */
  rows: SpecRowErrors[];
  /** Error of the list as a whole (too many rows). */
  list?: Message;
  valid: boolean;
}

let keySeq = 0;

export function newSpecRow(name = '', value = '', nameEn = '', valueEn = ''): SpecRowValue {
  keySeq += 1;
  return { key: `spec-${keySeq}`, name, value, nameEn, valueEn };
}

export function specsToRows(specs: readonly ProductSpec[] | undefined): SpecRowValue[] {
  return (specs ?? []).map((spec) => newSpecRow(spec.name, spec.value, spec.name_en, spec.value_en));
}

/** Length in characters as the backend counts them (code points, not UTF-16 units). */
function charLength(text: string): number {
  return [...text].length;
}

/** A row the user left completely blank is ignored (not an error, not sent). */
export function isBlankRow(row: Pick<SpecRowValue, SpecPart>): boolean {
  return SPEC_PARTS.every((part) => row[part].trim() === '');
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
    if (charLength(row.nameEn.trim()) > PRODUCT_SPEC_NAME_MAX) {
      errors.nameEn = msg('validation.maxChars', { max: PRODUCT_SPEC_NAME_MAX });
    }
    if (charLength(row.valueEn.trim()) > PRODUCT_SPEC_VALUE_MAX) {
      errors.valueEn = msg('validation.maxChars', { max: PRODUCT_SPEC_VALUE_MAX });
    }
    return errors;
  });
  const filled = rows.filter((row) => !isBlankRow(row)).length;
  const list = filled > PRODUCT_SPECS_MAX ? msg('adminProducts.specsTooMany', { max: PRODUCT_SPECS_MAX }) : undefined;
  const valid = !list && rowErrors.every((e) => Object.keys(e).length === 0);
  return { rows: rowErrors, list, valid };
}

/** API value: trimmed, blank rows and missing translations dropped, order kept. */
export function rowsToSpecs(rows: readonly SpecRowValue[]): ProductSpec[] {
  return rows
    .filter((row) => !isBlankRow(row))
    .map((row) => {
      const spec: ProductSpec = { name: row.name.trim(), value: row.value.trim() };
      if (row.nameEn.trim()) spec.name_en = row.nameEn.trim();
      if (row.valueEn.trim()) spec.value_en = row.valueEn.trim();
      return spec;
    });
}

export function specsEqual(a: readonly ProductSpec[], b: readonly ProductSpec[]): boolean {
  const same = (x: ProductSpec, y: ProductSpec) =>
    x.name === y.name && x.value === y.value && x.name_en === y.name_en && x.value_en === y.value_en;
  return a.length === b.length && a.every((spec, i) => same(spec, b[i]));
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
export function specInputId(rowKey: string, part: SpecPart): string {
  return `product-${rowKey}-${part}`;
}

/** id of the first invalid spec input, or null. */
export function firstInvalidSpecInput(rows: readonly SpecRowValue[], validation: SpecsValidation): string | null {
  for (let i = 0; i < rows.length; i += 1) {
    const errors = validation.rows[i];
    const part = SPEC_PARTS.find((p) => errors?.[p]);
    if (part) return specInputId(rows[i].key, part);
  }
  return null;
}
