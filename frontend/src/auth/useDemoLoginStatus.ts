import { useQuery } from '@tanstack/react-query';
import * as authApi from '../api/auth';
import { queryKeys } from '../lib/queryKeys';

/**
 * Is the one-click demo login switched on (GET /auth/demo-login)? False while loading and on errors:
 * the demo actions simply stay hidden.
 */
export function useDemoLoginEnabled(): boolean {
  const { data } = useQuery({
    queryKey: queryKeys.demoLogin,
    queryFn: ({ signal }) => authApi.getDemoLoginStatus(signal),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  return data?.enabled === true;
}
