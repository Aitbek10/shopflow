import { errorMessage, isApiError } from '../../../api';
import { messageText, type Message } from '../../../i18n/admin';
import { detailMessage } from '../../../lib/errors';

/** What went wrong with a form as a whole: our own message or a failed request. */
export type FormFailure = { message: Message } | { error: unknown };

/** Text of a failure in the current language (call useI18n in the component to follow a switch). */
export function failureText(failure: FormFailure | null): string | null {
  if (!failure) return null;
  return 'message' in failure ? messageText(failure.message) : errorMessage(failure.error);
}

export interface MappedApiError<F extends string> {
  /** Translatable errors for form fields. */
  fieldErrors: Partial<Record<F, Message>>;
  /** Form-level failure when the error could not be attached to a field (else null). */
  formError: FormFailure | null;
}

/**
 * Maps an API error onto form fields:
 * - 422 validation errors via `fieldMap` (backend field name -> form field),
 * - known plain `detail` strings via `detailToField` (e.g. 409 duplicate slug -> "slug").
 * Anything that cannot be attached to a field becomes `formError`.
 */
export function mapApiError<F extends string>(
  error: unknown,
  fieldMap: Readonly<Record<string, F>>,
  detailToField: Readonly<Record<string, F>> = {},
): MappedApiError<F> {
  const fieldErrors: Partial<Record<F, Message>> = {};
  if (!isApiError(error)) return { fieldErrors, formError: { error } };

  let unmapped = false;
  for (const [key, message] of Object.entries(error.fieldMessages)) {
    const field = Object.hasOwn(fieldMap, key) ? fieldMap[key] : undefined;
    if (!field) {
      unmapped = true;
      continue;
    }
    if (!fieldErrors[field]) fieldErrors[field] = message;
  }

  const detail = error.detailText;
  if (detail && Object.hasOwn(detailToField, detail)) {
    const message = detailMessage(detail);
    if (message) fieldErrors[detailToField[detail]] = message;
  }

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  return { fieldErrors, formError: hasFieldErrors && !unmapped ? null : { error } };
}

/** Focuses the first control (by element id) that has an error, in form order. */
export function focusFirstError<F extends string>(
  order: readonly F[],
  errors: Partial<Record<F, unknown>>,
  idFor: (field: F) => string,
): void {
  const first = order.find((field) => errors[field]);
  if (!first) return;
  const el = document.getElementById(idFor(first));
  if (el instanceof HTMLElement) el.focus();
}
