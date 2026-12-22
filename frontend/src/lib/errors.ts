/**
 * English backend error details -> UI messages in both languages (texts: the "errors" namespace of
 * src/i18n). Strings collected from app/api and app/services of the backend (and the nginx rate
 * limiter). The functions return translatable messages; the string versions use the current language.
 */
import { messageText, msg, type Message, type PlainKey } from '../i18n';
import { orderStatusText } from './orderStatus';
import type { ValidationErrorItem } from '../api/types';

const EXACT: Record<string, PlainKey> = {
  // auth / users
  'Incorrect email or password': 'errors.wrongCredentials',
  'Email already registered': 'errors.emailTaken',
  'Inactive user': 'errors.inactiveUser',
  'Could not validate credentials': 'errors.invalidSession',
  'Not authenticated': 'errors.notAuthenticated',
  'Admin privileges required': 'errors.adminRequired',
  'Admins cannot deactivate themselves or revoke their own admin rights': 'errors.adminSelfChange',
  'Current password is missing or incorrect': 'errors.wrongCurrentPassword',
  'User not found': 'errors.userNotFound',
  'Too many failed attempts, please try again later': 'errors.tooManyAttempts',
  'Too many requests, please try again later': 'errors.tooManyRequests',
  // demo accounts
  'Demo login is disabled': 'errors.demoLoginDisabled',
  'Demo admin is read-only': 'errors.demoAdminReadOnly',
  'Demo accounts cannot be changed': 'errors.demoAccountLocked',
  'Demo accounts cannot write reviews': 'errors.demoNoReviews',
  // catalog
  'Category not found': 'errors.categoryNotFound',
  'Product not found': 'errors.productNotFound',
  'Category with this name already exists': 'errors.categoryNameTaken',
  'Category with this slug already exists': 'errors.categorySlugTaken',
  'Category with this name or slug already exists': 'errors.categoryTaken',
  'Product with this slug already exists': 'errors.productSlugTaken',
  'Product conflicts with existing data (duplicate slug or missing category)': 'errors.productConflict',
  'min_price must not be greater than max_price': 'errors.priceRange',
  // cart
  'Not enough stock': 'errors.notEnoughStock',
  'Item not in cart': 'errors.notInCart',
  'Cart is empty': 'errors.cartEmpty',
  'Cart was modified concurrently, please retry': 'errors.cartConflict',
  // orders
  'Order not found': 'errors.orderNotFound',
  'Order total is too large: split the cart into several orders': 'errors.orderTooLarge',
  'Order status was changed concurrently, please retry': 'errors.orderStatusConflict',
  // product images (admin upload)
  'Image is empty': 'errors.imageEmpty',
  'Image is too large (max 2 MB)': 'errors.imageTooLarge',
  'Unsupported image type: use PNG, JPEG or WebP': 'errors.imageType',
  'Image content does not match its declared type': 'errors.imageMismatch',
  'Product image was changed concurrently, please retry': 'errors.imageConflict',
  'Product image not found': 'errors.imageNotFound',
  // favorites
  'Favorites limit reached: remove some products first': 'errors.favoritesLimit',
  // reviews
  'You have already reviewed this product': 'errors.reviewExists',
  'You can only change your own reviews': 'errors.reviewNotOwn',
  'Review not found': 'errors.reviewNotFound',
  // promo codes
  'Promo code not found': 'errors.promoNotFound',
  'Promo code is not active yet': 'errors.promoNotActive',
  'Promo code has expired': 'errors.promoExpired',
  'Promo code usage limit reached': 'errors.promoLimit',
  'You have already used this promo code': 'errors.promoAlreadyUsed',
  'Order total is below the minimum for this promo code': 'errors.promoBelowMinimum',
  'Promo code already exists': 'errors.promoTaken',
  'Promo code has already been used: deactivate it instead of deleting': 'errors.promoInUse',
  'Percent discount must be between 1 and 90': 'errors.promoPercentRange',
  'valid_from must be earlier than valid_until': 'errors.promoDates',
  // password reset
  'Invalid or expired password reset token': 'errors.resetTokenInvalid',
  // misc
  'Database unavailable': 'errors.unavailable',
  'Invalid value: out of range or contains unsupported characters': 'errors.badValue',
  'Not Found': 'errors.notFound',
  'Method Not Allowed': 'errors.notAllowed',
  'Internal Server Error': 'errors.internal',
};

type Rule = [RegExp, (...groups: string[]) => Message];

const PATTERNS: Rule[] = [
  [/^Field\(s\) cannot be null: (.+)$/, (fields) => msg('errors.nullFields', { fields })],
  [/^Quantity per item cannot exceed (\d+)$/, (max) => msg('errors.maxPerItem', { max })],
  [/^Product '(.+)' is no longer available$/s, (name) => msg('errors.productUnavailable', { name })],
  [/^Not enough stock for product '(.+)'$/s, (name) => msg('errors.productNotEnough', { name })],
  [
    /^You already have (\d+) unpaid order\(s\): pay or cancel them before ordering again$/,
    (limit) => msg('errors.unpaidLimit', { limit }),
  ],
  [
    /^Only pending orders can be cancelled \(current status: ([\w.]+)\)$/,
    (status) => msg('errors.cancelOnlyPending', { status: orderStatusText(status) }),
  ],
  [
    /^Cannot change status from ([\w.]+) to ([\w.]+)$/,
    (from, to) => msg('errors.statusChange', { from: orderStatusText(from), to: orderStatusText(to) }),
  ],
  [/^days must be one of (.+)$/, (list) => msg('errors.daysOneOf', { list })],
  [/^(\w+) not found$/, () => msg('errors.notFound')],
];

/** Message for a backend `detail` string. Returns null when it is not known. */
export function detailMessage(detail: string): Message | null {
  const text = detail.trim();
  if (Object.hasOwn(EXACT, text)) return msg(EXACT[text]);
  for (const [re, build] of PATTERNS) {
    const match = re.exec(text);
    if (match) return build(...match.slice(1));
  }
  return null;
}

/** Translates a backend `detail` string into the current language; null when it is not known. */
export function translateDetail(detail: string): string | null {
  const message = detailMessage(detail);
  return message ? messageText(message) : null;
}

const STATUS_KEYS: Readonly<Record<number, PlainKey>> = {
  0: 'errors.network',
  400: 'errors.status400',
  401: 'errors.notAuthenticated',
  403: 'errors.status403',
  404: 'errors.notFound',
  409: 'errors.status409',
  413: 'errors.status413',
  415: 'errors.status415',
  422: 'errors.validation',
  429: 'errors.tooManyRequests',
};

/** Fallback message for an HTTP status when the detail is unknown. */
export function statusMessage(status: number): Message {
  return msg(STATUS_KEYS[status] ?? (status >= 500 ? 'errors.status5xx' : 'errors.generic'));
}

function num(ctx: Record<string, unknown> | undefined, key: string): string {
  const value = ctx?.[key];
  return value === undefined || value === null ? '' : String(value);
}

/** Message for one FastAPI/Pydantic validation error. */
export function validationMessage(item: ValidationErrorItem): Message {
  const field = String(item.loc[item.loc.length - 1] ?? '');
  const ctx = item.ctx;
  const text = item.msg ?? '';
  switch (item.type) {
    case 'missing':
      return msg('errors.fieldRequired');
    case 'string_too_short': {
      const min = num(ctx, 'min_length');
      return min === '1' ? msg('errors.fieldEmpty') : msg('errors.fieldTooShort', { min });
    }
    case 'string_too_long':
      return msg('errors.fieldTooLong', { max: num(ctx, 'max_length') });
    case 'string_pattern_mismatch':
      if (field === 'slug') return msg('errors.fieldSlug');
      if (field === 'code') return msg('errors.fieldCode');
      return msg('errors.fieldFormat');
    case 'greater_than_equal':
      return msg('errors.fieldMin', { limit: num(ctx, 'ge') });
    case 'greater_than':
      return msg('errors.fieldGreater', { limit: num(ctx, 'gt') });
    case 'less_than_equal':
      return msg('errors.fieldMax', { limit: num(ctx, 'le') });
    case 'less_than':
      return msg('errors.fieldLess', { limit: num(ctx, 'lt') });
    case 'decimal_max_places':
      return msg('errors.fieldDecimals', { places: num(ctx, 'decimal_places') });
    case 'decimal_max_digits':
      return msg('errors.fieldTooBig');
    case 'int_parsing':
    case 'int_type':
    case 'int_from_float':
      return msg('errors.fieldInteger');
    case 'float_parsing':
    case 'float_type':
    case 'decimal_parsing':
    case 'decimal_type':
      return msg('errors.fieldNumber');
    case 'bool_parsing':
    case 'bool_type':
      return msg('errors.fieldInvalid');
    case 'enum':
    case 'literal_error':
      return msg('errors.fieldChoice');
    case 'timezone_aware':
    case 'datetime_parsing':
    case 'datetime_from_date_parsing':
    case 'datetime_type':
      return msg('errors.fieldDate');
    case 'extra_forbidden':
      return msg('errors.fieldExtra');
    case 'string_type':
      return msg('errors.fieldString');
    case 'value_error':
      if (/email/i.test(field) || /email address/i.test(text)) return msg('errors.fieldEmail');
      if (/Password must be at most (\d+) bytes/.test(text)) {
        return msg('validation.passwordTooLong');
      }
      if (/NUL/.test(text)) return msg('errors.fieldNul');
      if (field === 'image_url' || /image_url/.test(text)) {
        return msg('errors.fieldImageUrl');
      }
      if (/Percent discount must be between/.test(text)) return msg('errors.promoPercentRange');
      if (/valid_from must be earlier than valid_until/.test(text)) {
        return msg('errors.promoDates');
      }
      if (/days must be one of/.test(text)) return msg('errors.fieldDays');
      return msg('errors.fieldInvalid');
    default:
      return msg('errors.fieldInvalid');
  }
}

/** Text for one FastAPI/Pydantic validation error in the current language. */
export function translateValidationError(item: ValidationErrorItem): string {
  return messageText(validationMessage(item));
}
