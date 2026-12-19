import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { parsePage } from '../../../lib/pagination';

export type ParamChanges = Record<string, string | number | null | undefined>;

export interface UpdateParamsOptions {
  /** Drop ?page when other params change (default true). */
  resetPage?: boolean;
  /** Replace the history entry instead of pushing a new one (default false). */
  replace?: boolean;
}

/**
 * List state kept in the URL (filters + 1-based ?page=N), shared by the admin tables.
 * `update({ status: 'paid' })` sets/removes params and resets the page.
 */
export function useListParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get('page'));

  const update = useCallback(
    (changes: ParamChanges, options: UpdateParamsOptions = {}) => {
      const { resetPage = true, replace = false } = options;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === undefined || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          if (resetPage && !('page' in changes)) next.delete('page');
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const setPage = useCallback(
    (nextPage: number) => update({ page: nextPage > 1 ? nextPage : null }, { resetPage: false }),
    [update],
  );

  return { searchParams, page, update, setPage };
}

/** Parses a positive integer id from a string (URL param / input); null when invalid. */
export function parseId(value: string | null | undefined): number | null {
  if (!value || !/^\d{1,10}$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return Number.isSafeInteger(n) && n > 0 && n <= 2_147_483_647 ? n : null;
}
