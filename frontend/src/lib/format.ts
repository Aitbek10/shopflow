/**
 * Formatting helpers for the current UI language (ru-RU / en-US). The language is an optional last
 * argument; components that use these helpers must call useI18n() to re-render on a switch.
 * Prices are always in the store currency (rubles), only their notation changes.
 */
import { LANGS, LOCALES, getLang, translateTo, type Lang } from '../i18n';

const CURRENCY: string = (import.meta.env.VITE_CURRENCY as string | undefined) || 'RUB';

interface Formatters {
  money: Intl.NumberFormat;
  number: Intl.NumberFormat;
  rating: Intl.NumberFormat;
  date: Intl.DateTimeFormat;
  dateTime: Intl.DateTimeFormat;
}

function moneyFormatter(lang: Lang): Intl.NumberFormat {
  const create = (currency: string) =>
    new Intl.NumberFormat(LOCALES[lang], {
      style: 'currency',
      currency,
      // "₽24,990" in English too, instead of "RUB 24,990".
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  try {
    return create(CURRENCY);
  } catch {
    return create('RUB'); // invalid VITE_CURRENCY
  }
}

function createFormatters(lang: Lang): Formatters {
  const locale = LOCALES[lang];
  return {
    money: moneyFormatter(lang),
    number: new Intl.NumberFormat(locale),
    rating: new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
    dateTime: new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: lang === 'ru' ? '2-digit' : 'numeric',
      minute: '2-digit',
    }),
  };
}

const FORMATTERS = Object.fromEntries(LANGS.map((lang) => [lang, createFormatters(lang)])) as Record<Lang, Formatters>;

export const currencyCode = FORMATTERS.ru.money.resolvedOptions().currency;

/** Parses a decimal string ("24990.00") or number to a number (NaN-safe -> 0). */
export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** "24990.00" -> "24 990 ₽" (ru, non-breaking spaces as produced by Intl) / "₽24,990" (en). */
export function formatMoney(value: string | number | null | undefined, lang: Lang = getLang()): string {
  return FORMATTERS[lang].money.format(toNumber(value));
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

function toDate(value: string | Date): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "20 декабря 2026 г." / "December 20, 2026" */
export function formatDate(value: string | Date, lang: Lang = getLang()): string {
  const d = toDate(value);
  return d ? FORMATTERS[lang].date.format(d) : '';
}

/** "20 дек. 2026 г., 14:05" / "Dec 20, 2026, 2:05 PM" */
export function formatDateTime(value: string | Date, lang: Lang = getLang()): string {
  const d = toDate(value);
  return d ? FORMATTERS[lang].dateTime.format(d) : '';
}

export function formatNumber(value: number, lang: Lang = getLang()): string {
  return FORMATTERS[lang].number.format(value);
}

/** Human readable wait time for 429 Retry-After: "30 сек." / "2 мин." or "30 sec." / "2 min." */
export function formatRetryAfter(seconds: number, lang: Lang = getLang()): string {
  if (seconds < 60) return translateTo(lang, 'common.waitSeconds', { seconds: Math.max(1, Math.ceil(seconds)) });
  return translateTo(lang, 'common.waitMinutes', { minutes: Math.ceil(seconds / 60) });
}

/** Order number shown to users: "№ 42" / "#42". */
export function formatOrderNumber(id: number, lang: Lang = getLang()): string {
  return translateTo(lang, 'common.orderNumber', { id });
}

/** "4.33" -> "4,3" / "4.3" (one decimal); null/invalid -> "". */
export function formatRating(value: string | number | null | undefined, lang: Lang = getLang()): string {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  return Number.isFinite(n) ? FORMATTERS[lang].rating.format(n) : '';
}
