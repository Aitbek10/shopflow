import { useCallback, useState } from 'react';
import { ApiError, errorMessage } from '../../../api';
import { useI18n } from '../../../i18n';
import { useCountdown } from './useCountdown';

/**
 * Form-level API error state shared by the auth/profile forms:
 * keeps the last error and runs a countdown when the server answered 429 with Retry-After.
 */
export function useApiFormError() {
  useI18n(); // the message below follows a language switch
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const { remaining, start, reset } = useCountdown();

  const report = useCallback(
    (e: unknown) => {
      setFailure({ error: e });
      if (e instanceof ApiError && e.status === 429 && e.retryAfter) start(e.retryAfter);
    },
    [start],
  );

  const clear = useCallback(() => {
    setFailure(null);
    reset();
  }, [reset]);

  return {
    /** The last ApiError (null for non-API failures). */
    error: failure?.error instanceof ApiError ? failure.error : null,
    /** Message of the last failure in the current UI language. */
    message: failure ? errorMessage(failure.error) : null,
    /** Seconds until the user may retry after a 429 (0 = allowed). */
    retryIn: remaining,
    report,
    clear,
  };
}
