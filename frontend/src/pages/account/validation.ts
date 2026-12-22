/**
 * Client-side validation for the account area. Limits mirror the backend schemas
 * (app/schemas/user.py, app/schemas/order.py) so most mistakes are caught before a request.
 * Validators return translatable messages: forms keep them and render tm(error).
 */
import { msg, type Message } from '../../i18n';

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

export type FieldErrors<K extends string> = Partial<Record<K, Message>>;

/** Number of Unicode code points (what Python's len() counts). */
export function charLength(value: string): number {
  return [...value].length;
}

/** UTF-8 byte length (bcrypt limit is 72 bytes; Cyrillic letters take 2 bytes). */
export function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function hasErrors(errors: Record<string, Message | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

export function validateEmail(value: string): Message | undefined {
  const v = value.trim();
  if (!v) return msg('validation.emailRequired');
  if (!EMAIL_RE.test(v)) return msg('validation.emailInvalid');
  return undefined;
}

/** Login form: only presence is checked (wrong passwords are the server's business). */
export function validateLoginPassword(value: string): Message | undefined {
  return value ? undefined : msg('validation.passwordRequired');
}

/** New password: 8+ characters and at most 72 bytes in UTF-8. */
export function validateNewPassword(value: string): Message | undefined {
  if (!value) return msg('validation.passwordRequired');
  if (charLength(value) < PASSWORD_MIN_CHARS) return msg('validation.minChars', { min: PASSWORD_MIN_CHARS });
  if (utf8Length(value) > PASSWORD_MAX_BYTES) {
    return msg('validation.passwordTooLong');
  }
  return undefined;
}

export function validatePasswordConfirm(password: string, confirm: string): Message | undefined {
  if (!confirm) return msg('validation.passwordRepeat');
  if (password !== confirm) return msg('validation.passwordMismatch');
  return undefined;
}

export function validateFullName(value: string): Message | undefined {
  if (charLength(value.trim()) > FULL_NAME_MAX) return msg('validation.maxChars', { max: FULL_NAME_MAX });
  return undefined;
}

export function validateAddress(value: string): Message | undefined {
  const v = value.trim();
  if (!v) return msg('validation.addressRequired');
  if (charLength(v) < ADDRESS_MIN) return msg('validation.addressTooShort', { min: ADDRESS_MIN });
  if (charLength(v) > ADDRESS_MAX) return msg('validation.maxChars', { max: ADDRESS_MAX });
  return undefined;
}

export function validatePhone(value: string): Message | undefined {
  const v = value.trim();
  if (!v) return undefined;
  if (charLength(v) > PHONE_MAX) return msg('validation.maxChars', { max: PHONE_MAX });
  const digits = v.replace(/\D/g, '').length;
  if (!PHONE_RE.test(v) || digits < 5) {
    return msg('validation.phoneInvalid');
  }
  return undefined;
}

export function validateComment(value: string): Message | undefined {
  if (charLength(value.trim()) > COMMENT_MAX) return msg('validation.maxChars', { max: COMMENT_MAX });
  return undefined;
}

/** Empty / whitespace-only optional text -> null (so the backend stores NULL, not ""). */
export function optionalText(value: string): string | null {
  const v = value.trim();
  return v ? v : null;
}
