import { useCallback, useState } from 'react';
import { ApiError, errorMessage } from '../../../api';
import { useCountdown } from './useCountdown';

/**
 * Form-level API error state shared by the auth/profile forms:
 * keeps the last error and runs a countdown when the server answered 429 with Retry-After.
 */
export function useApiFormError() {
  const [error, setError] = useState<ApiError | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { remaining, start, reset } = useCountdown();

  const report = useCallback(
    (e: unknown) => {
      const apiError = e instanceof ApiError ? e : null;
      setError(apiError);
      setMessage(errorMessage(e));
      if (apiError?.status === 429 && apiError.retryAfter) start(apiError.retryAfter);
    },
    [start],
  );

  const clear = useCallback(() => {
    setError(null);
    setMessage(null);
    reset();
  }, [reset]);

  return {
    /** The last ApiError (null for non-API failures). */
    error,
    /** Russian message of the last failure. */
    message,
    /** Seconds until the user may retry after a 429 (0 = allowed). */
    retryIn: remaining,
    report,
    clear,
  };
}
