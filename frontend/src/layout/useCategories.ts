import { useQuery } from '@tanstack/react-query';
import { listCategories } from '../api/catalog';
import { queryKeys } from '../lib/queryKeys';

/** Public category list (shared cache with every page that calls it). */
export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories.list(),
    queryFn: ({ signal }) => listCategories(signal),
    staleTime: 10 * 60 * 1000,
  });
}
