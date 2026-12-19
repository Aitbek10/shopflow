/**
 * Client-side validation for the account area. Limits mirror the backend schemas
 * (app/schemas/user.py, app/schemas/order.py) so most mistakes are caught before a request.
 */

export const PASSWORD_MIN_CHARS = 8;
export const PASSWORD_MAX_BYTES = 72;
export const FULL_NAME_MAX = 255;
export const ADDRESS_MIN = 5;
export const ADDRESS_MAX = 1000;
export const PHONE_MAX = 32;
export const COMMENT_MAX = 2000;

/** Simple sanity check; the backend does the strict validation (422 -> field error). */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Digits, spaces, brackets, dashes and an optional leading "+". */
const PHONE_RE = /^\+?[\d\s()-]+$/;

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

/** Number of Unicode code points (what Python's len() counts). */
export function charLength(value: string): number {
  return [...value].length;
}

/** UTF-8 byte length (bcrypt limit is 72 bytes; Cyrillic letters take 2 bytes). */
export function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

export function validateEmail(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Введите email.';
  if (!EMAIL_RE.test(v)) return 'Введите корректный email, например name@example.com.';
  return undefined;
}

/** Login form: only presence is checked (wrong passwords are the server's business). */
export function validateLoginPassword(value: string): string | undefined {
  return value ? undefined : 'Введите пароль.';
}

/** New password: 8+ characters and at most 72 bytes in UTF-8. */
export function validateNewPassword(value: string): string | undefined {
  if (!value) return 'Введите пароль.';
  if (charLength(value) < PASSWORD_MIN_CHARS) return `Не менее ${PASSWORD_MIN_CHARS} символов.`;
  if (utf8Length(value) > PASSWORD_MAX_BYTES) {
    return 'Пароль слишком длинный: не более 72 байт (кириллица занимает 2 байта на символ).';
  }
  return undefined;
}

export function validatePasswordConfirm(password: string, confirm: string): string | undefined {
  if (!confirm) return 'Повторите пароль.';
  if (password !== confirm) return 'Пароли не совпадают.';
  return undefined;
}

export function validateFullName(value: string): string | undefined {
  if (charLength(value.trim()) > FULL_NAME_MAX) return `Не более ${FULL_NAME_MAX} символов.`;
  return undefined;
}

export function validateAddress(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Укажите адрес доставки.';
  if (charLength(v) < ADDRESS_MIN) return `Адрес слишком короткий: минимум ${ADDRESS_MIN} символов.`;
  if (charLength(v) > ADDRESS_MAX) return `Не более ${ADDRESS_MAX} символов.`;
  return undefined;
}

export function validatePhone(value: string): string | undefined {
  const v = value.trim();
  if (!v) return undefined;
  if (charLength(v) > PHONE_MAX) return `Не более ${PHONE_MAX} символов.`;
  const digits = v.replace(/\D/g, '').length;
  if (!PHONE_RE.test(v) || digits < 5) {
    return 'Введите телефон цифрами, например +7 900 000-00-00.';
  }
  return undefined;
}

export function validateComment(value: string): string | undefined {
  if (charLength(value.trim()) > COMMENT_MAX) return `Не более ${COMMENT_MAX} символов.`;
  return undefined;
}

/** Empty / whitespace-only optional text -> null (so the backend stores NULL, not ""). */
export function optionalText(value: string): string | null {
  const v = value.trim();
  return v ? v : null;
}
