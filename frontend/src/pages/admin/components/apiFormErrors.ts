import { errorMessage, isApiError } from '../../../api';

export interface MappedApiError<F extends string> {
  /** Errors for form fields (Russian). */
  fieldErrors: Partial<Record<F, string>>;
  /** Form-level message when the error could not be attached to a field (else null). */
  formError: string | null;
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
  const fieldErrors: Partial<Record<F, string>> = {};
  if (!isApiError(error)) return { fieldErrors, formError: errorMessage(error) };

  let unmapped = false;
  for (const [key, message] of Object.entries(error.fieldErrors)) {
    const field = Object.hasOwn(fieldMap, key) ? fieldMap[key] : undefined;
    if (!field) {
      unmapped = true;
      continue;
    }
    if (!fieldErrors[field]) fieldErrors[field] = message;
  }

  const detail = error.detailText;
  if (detail && Object.hasOwn(detailToField, detail)) {
    fieldErrors[detailToField[detail]] = error.message;
  }

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  return { fieldErrors, formError: hasFieldErrors && !unmapped ? null : error.message };
}

/** Focuses the first control (by element id) that has an error, in form order. */
export function focusFirstError<F extends string>(
  order: readonly F[],
  errors: Partial<Record<F, string>>,
  idFor: (field: F) => string,
): void {
  const first = order.find((field) => errors[field]);
  if (!first) return;
  const el = document.getElementById(idFor(first));
  if (el instanceof HTMLElement) el.focus();
}
