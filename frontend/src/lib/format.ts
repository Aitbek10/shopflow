/** Formatting helpers (ru-RU). */

const CURRENCY: string = (import.meta.env.VITE_CURRENCY as string | undefined) || 'RUB';

let moneyFormatter: Intl.NumberFormat;
try {
  moneyFormatter = new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: CURRENCY,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
} catch {
  moneyFormatter = new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export const currencyCode = moneyFormatter.resolvedOptions().currency;

/** Parses a decimal string ("24990.00") or number to a number (NaN-safe -> 0). */
export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** "24990.00" -> "24 990 ₽" (spaces are non-breaking, as produced by Intl). */
export function formatMoney(value: string | number | null | undefined): string {
  return moneyFormatter.format(toNumber(value));
}

/** Multiplies a decimal string price by a quantity, rounding to cents. */
export function multiplyMoney(price: string | number, quantity: number): number {
  return Math.round(toNumber(price) * 100 * quantity) / 100;
}

/** Sums money values without floating point drift (cents). */
export function sumMoney(values: (string | number)[]): number {
  return values.reduce<number>((acc, v) => acc + Math.round(toNumber(v) * 100), 0) / 100;
}

/** Number -> decimal string with 2 places ("1290.00"), as the backend sends. */
export function toDecimalString(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const numberFormatter = new Intl.NumberFormat('ru-RU');

function toDate(value: string | Date): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "20 декабря 2026 г." */
export function formatDate(value: string | Date): string {
  const d = toDate(value);
  return d ? dateFormatter.format(d) : '';
}

/** "20 дек. 2026 г., 14:05" */
export function formatDateTime(value: string | Date): string {
  const d = toDate(value);
  return d ? dateTimeFormatter.format(d) : '';
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/**
 * Russian plural form: plural(5, ['товар', 'товара', 'товаров']) -> 'товаров'.
 */
export function plural(n: number, forms: readonly [one: string, few: string, many: string]): string {
  const abs = Math.abs(Math.trunc(n));
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export const PRODUCT_FORMS = ['товар', 'товара', 'товаров'] as const;

/** "3 товара" */
export function formatCount(n: number, forms: readonly [string, string, string] = PRODUCT_FORMS): string {
  return `${formatNumber(n)} ${plural(n, forms)}`;
}

/** Human readable wait time for 429 Retry-After: "30 сек." / "2 мин." */
export function formatRetryAfter(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.ceil(seconds))} сек.`;
  return `${Math.ceil(seconds / 60)} мин.`;
}

/** Order number shown to users: "№ 42". */
export function formatOrderNumber(id: number): string {
  return `№ ${id}`;
}

const ratingFormatter = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "4.33" -> "4,3" (one decimal); null/invalid -> "". */
export function formatRating(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  return Number.isFinite(n) ? ratingFormatter.format(n) : '';
}

export const REVIEW_FORMS = ['отзыв', 'отзыва', 'отзывов'] as const;
