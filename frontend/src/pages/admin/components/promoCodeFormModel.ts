/**
 * Pure logic of the admin promo code form and list: values <-> API payloads, client-side validation
 * (same rules as the backend schema) and the status shown in the list.
 * Validators return translatable messages: the form keeps them and renders tm(error).
 */
import type { DiscountType, PromoCodeCreate, PromoCodeRead, PromoCodeUpdate } from '../../../api/types';
import { getLang, msg, translateTo, type Lang, type Message, type PlainKey } from '../../../i18n/admin';
import { formatMoney, formatNumber, toNumber } from '../../../lib/format';
import { MAX_INT32 } from './productFormModel';

export const PROMO_CODE_MIN = 3;
export const PROMO_CODE_MAX = 32;
export const PROMO_DESCRIPTION_MAX = 255;
export const PERCENT_MIN = 1;
export const PERCENT_MAX = 90;
const PROMO_CODE_PATTERN = /^[A-Z0-9_-]+$/;
/** Backend: value NUMERIC(10, 2), min_order_total NUMERIC(14, 2). */
const VALUE_MAX_INTEGER_DIGITS = 8;
const MIN_TOTAL_MAX_INTEGER_DIGITS = 12;

export interface PromoCodeFormValues {
  code: string;
  description: string;
  discountType: DiscountType;
  value: string;
  minOrderTotal: string;
  /** "" = unlimited. */
  maxUses: string;
  /** `<input type="datetime-local">` values (local time, "YYYY-MM-DDTHH:mm"); "" = not set. */
  validFrom: string;
  validUntil: string;
  isActive: boolean;
}

export type PromoCodeField = keyof PromoCodeFormValues;
export type PromoCodeFormErrors = Partial<Record<PromoCodeField, Message>>;

export const PROMO_FIELD_ORDER: readonly PromoCodeField[] = [
  'code',
  'description',
  'discountType',
  'value',
  'minOrderTotal',
  'maxUses',
  'validFrom',
  'validUntil',
  'isActive',
];

/** Backend field name (422 `loc`) -> form field. */
export const PROMO_API_FIELDS: Readonly<Record<string, PromoCodeField>> = {
  code: 'code',
  description: 'description',
  discount_type: 'discountType',
  value: 'value',
  min_order_total: 'minOrderTotal',
  max_uses: 'maxUses',
  valid_from: 'validFrom',
  valid_until: 'validUntil',
  is_active: 'isActive',
};

/** Known plain error details -> form field. */
export const PROMO_API_DETAILS: Readonly<Record<string, PromoCodeField>> = {
  'Promo code already exists': 'code',
  'Percent discount must be between 1 and 90': 'value',
  'valid_from must be earlier than valid_until': 'validUntil',
};

export const PROMO_DELETE_USED_DETAIL = 'Promo code has already been used: deactivate it instead of deleting';

export const EMPTY_PROMO_VALUES: PromoCodeFormValues = {
  code: '',
  description: '',
  discountType: 'percent',
  value: '',
  minOrderTotal: '0',
  maxUses: '',
  validFrom: '',
  validUntil: '',
  isActive: true,
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** ISO date-time -> datetime-local value in the browser's time zone ("" for null/invalid). */
export function isoToLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local value (local time) -> timezone-aware ISO string (UTC), or null when empty/invalid. */
export function localInputToIso(value: string): string | null {
  const text = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(text)) return null;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "24990.00" -> "24990", "12.50" -> "12.50" (for inputs). */
function decimalToInput(value: string | number): string {
  const n = toNumber(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function promoToValues(promo: PromoCodeRead): PromoCodeFormValues {
  return {
    code: promo.code,
    description: promo.description ?? '',
    discountType: promo.discount_type,
    value: decimalToInput(promo.value),
    minOrderTotal: decimalToInput(promo.min_order_total),
    maxUses: promo.max_uses === null ? '' : String(promo.max_uses),
    validFrom: isoToLocalInput(promo.valid_from),
    validUntil: isoToLocalInput(promo.valid_until),
    isActive: promo.is_active,
  };
}

/** Upper-cases and trims a typed code ("demo10 " -> "DEMO10"). */
export function normalizePromoCode(input: string): string {
  return input.trim().toUpperCase();
}

type DecimalResult = { value: string; error?: undefined } | { value?: undefined; error: Message | null };

/**
 * "1 290,5" -> "1290.50"; >= 0, max 2 decimals, at most `maxIntegerDigits` before the point.
 * `emptyError` is reported for an empty input (null: an empty input is not a mistake).
 */
export function parseDecimal(
  input: string,
  maxIntegerDigits: number,
  emptyError: Message | null = null,
): DecimalResult {
  const compact = input.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!compact) return { error: emptyError };
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(compact);
  if (!match) {
    if (/^-/.test(compact)) return { error: msg('adminPromos.amountNegative') };
    if (/^\d+\.\d{3,}$/.test(compact)) return { error: msg('admin.tooManyDecimals') };
    return { error: msg('adminPromos.amountFormat') };
  }
  const integer = match[1].replace(/^0+(?=\d)/, '');
  if (integer.length > maxIntegerDigits) return { error: msg('adminPromos.amountTooBig') };
  return { value: `${integer}.${(match[2] ?? '').padEnd(2, '0')}` };
}

export function validatePromoCode(values: PromoCodeFormValues, isEdit = false): PromoCodeFormErrors {
  const errors: PromoCodeFormErrors = {};

  if (!isEdit) {
    const code = normalizePromoCode(values.code);
    if (!code) errors.code = msg('adminPromos.codeRequired');
    else if (code.length < PROMO_CODE_MIN || code.length > PROMO_CODE_MAX) {
      errors.code = msg('adminPromos.codeLength', { min: PROMO_CODE_MIN, max: PROMO_CODE_MAX });
    } else if (!PROMO_CODE_PATTERN.test(code)) {
      errors.code = msg('adminPromos.codeFormat');
    }
  }

  if (values.description.trim().length > PROMO_DESCRIPTION_MAX) {
    errors.description = msg('validation.maxChars', { max: PROMO_DESCRIPTION_MAX });
  }

  const value = parseDecimal(values.value, VALUE_MAX_INTEGER_DIGITS, msg('adminPromos.valueRequired'));
  if (value.error) errors.value = value.error;
  else if (values.discountType === 'percent') {
    const n = Number(value.value);
    if (n < PERCENT_MIN || n > PERCENT_MAX) {
      errors.value = msg('adminPromos.percentRange', { min: PERCENT_MIN, max: PERCENT_MAX });
    }
  } else if (Number(value.value) <= 0) {
    errors.value = msg('adminPromos.valuePositive');
  }

  const minTotal = parseDecimal(values.minOrderTotal || '0', MIN_TOTAL_MAX_INTEGER_DIGITS);
  if (minTotal.error) errors.minOrderTotal = minTotal.error;

  const maxUses = values.maxUses.trim();
  if (maxUses) {
    if (!/^\d+$/.test(maxUses)) errors.maxUses = msg('adminPromos.maxUsesInteger');
    else if (Number(maxUses) < 1) errors.maxUses = msg('adminPromos.maxUsesMin');
    else if (Number(maxUses) > MAX_INT32) errors.maxUses = msg('errors.fieldTooBig');
  }

  const from = values.validFrom.trim();
  const until = values.validUntil.trim();
  const fromIso = from ? localInputToIso(from) : null;
  const untilIso = until ? localInputToIso(until) : null;
  if (from && !fromIso) errors.validFrom = msg('adminPromos.dateIncomplete');
  if (until && !untilIso) errors.validUntil = msg('adminPromos.dateIncomplete');
  if (fromIso && untilIso && new Date(fromIso) >= new Date(untilIso)) {
    errors.validUntil = msg('adminPromos.dateOrder');
  }
  return errors;
}

function textOrNull(value: string): string | null {
  const text = value.trim();
  return text ? text : null;
}

function payloadValue(values: PromoCodeFormValues, field: Exclude<PromoCodeField, 'code'>) {
  switch (field) {
    case 'description':
      return textOrNull(values.description);
    case 'discountType':
      return values.discountType;
    case 'value':
      return parseDecimal(values.value, VALUE_MAX_INTEGER_DIGITS).value ?? values.value;
    case 'minOrderTotal':
      return parseDecimal(values.minOrderTotal || '0', MIN_TOTAL_MAX_INTEGER_DIGITS).value ?? '0.00';
    case 'maxUses':
      return values.maxUses.trim() ? Number(values.maxUses.trim()) : null;
    case 'validFrom':
      return localInputToIso(values.validFrom);
    case 'validUntil':
      return localInputToIso(values.validUntil);
    case 'isActive':
      return values.isActive;
  }
}

/** POST /promo-codes body (call after validatePromoCode passed). */
export function buildPromoCreate(values: PromoCodeFormValues): PromoCodeCreate {
  return {
    code: normalizePromoCode(values.code),
    description: textOrNull(values.description),
    discount_type: values.discountType,
    value: payloadValue(values, 'value') as string,
    min_order_total: payloadValue(values, 'minOrderTotal') as string,
    max_uses: payloadValue(values, 'maxUses') as number | null,
    valid_from: payloadValue(values, 'validFrom') as string | null,
    valid_until: payloadValue(values, 'validUntil') as string | null,
    is_active: values.isActive,
  };
}

const UPDATE_FIELDS: Record<Exclude<PromoCodeField, 'code'>, keyof PromoCodeUpdate> = {
  description: 'description',
  discountType: 'discount_type',
  value: 'value',
  minOrderTotal: 'min_order_total',
  maxUses: 'max_uses',
  validFrom: 'valid_from',
  validUntil: 'valid_until',
  isActive: 'is_active',
};

/** PATCH body with ONLY the fields that differ from the starting values (the code is never sent). */
export function buildPromoUpdate(values: PromoCodeFormValues, initial: PromoCodeFormValues): PromoCodeUpdate {
  const patch: Record<string, unknown> = {};
  for (const [field, apiField] of Object.entries(UPDATE_FIELDS) as [Exclude<PromoCodeField, 'code'>, string][]) {
    const next = payloadValue(values, field);
    const before = payloadValue(initial, field);
    if (next !== before) patch[apiField] = next;
  }
  // A changed discount type is re-checked together with the value (percent 1..90).
  if ('discount_type' in patch && !('value' in patch)) patch.value = payloadValue(values, 'value');
  return patch as PromoCodeUpdate;
}

export function isPromoDirty(values: PromoCodeFormValues, initial: PromoCodeFormValues): boolean {
  return (Object.keys(initial) as PromoCodeField[]).some((key) => values[key] !== initial[key]);
}

// ---------- List helpers ----------

export type PromoStatus = 'active' | 'inactive' | 'scheduled' | 'expired' | 'used_up';

/** Status shown in the list: switched off > expired > used up > not started yet > active. */
export function promoStatus(promo: PromoCodeRead, now: Date = new Date()): PromoStatus {
  if (!promo.is_active) return 'inactive';
  if (promo.valid_until && new Date(promo.valid_until) <= now) return 'expired';
  if (promo.max_uses !== null && promo.used_count >= promo.max_uses) return 'used_up';
  if (promo.valid_from && new Date(promo.valid_from) > now) return 'scheduled';
  return 'active';
}

export const PROMO_STATUS_KEYS: Record<PromoStatus, PlainKey> = {
  active: 'adminPromos.statusActive',
  inactive: 'adminPromos.statusInactive',
  scheduled: 'adminPromos.statusScheduled',
  expired: 'adminPromos.statusExpired',
  used_up: 'adminPromos.statusUsedUp',
};

/** "10 %" / "10%" or "500 ₽" / "₽500". */
export function formatDiscount(type: DiscountType, value: string | number, lang: Lang = getLang()): string {
  return type === 'percent'
    ? translateTo(lang, 'adminPromos.percent', { value: formatNumber(toNumber(value), lang) })
    : formatMoney(value, lang);
}

/** "3 / 100" or "3 / ∞". */
export function formatUsage(promo: Pick<PromoCodeRead, 'used_count' | 'max_uses'>): string {
  return `${formatNumber(promo.used_count)} / ${promo.max_uses === null ? '∞' : formatNumber(promo.max_uses)}`;
}
