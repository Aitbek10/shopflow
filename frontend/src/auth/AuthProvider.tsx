import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import * as authApi from '../api/auth';
import { ApiError } from '../api/client';
import { onUnauthorized } from '../api/events';
import { tokenStore } from '../api/tokenStore';
import type { DemoLoginRole, UserCreate, UserRead } from '../api/types';
import * as usersApi from '../api/users';
import { translate } from '../i18n';
import { getTokenExpiry, isTokenExpired } from '../lib/jwt';
import { loginPath } from '../lib/navigation';
import { queryKeys } from '../lib/queryKeys';
import { STORAGE_KEYS } from '../lib/storage';
import { useToast } from '../ui/toastContext';
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext';

function initialToken(): string | null {
  const token = tokenStore.get();
  if (token && isTokenExpired(token)) {
    tokenStore.set(null);
    return null;
  }
  return token;
}

export interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Auth state: token in localStorage ("shopflow.token"), current user via react-query (/users/me).
 * Handles the global 401 "unauthorized" event: logout + toast + redirect to /login?next=...
 * Must be rendered inside a Router, QueryClientProvider and ToastProvider.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [token, setToken] = useState<string | null>(initialToken);

  const clearUserData = useCallback(() => {
    void queryClient.cancelQueries({ queryKey: queryKeys.me });
    queryClient.removeQueries({ queryKey: queryKeys.me });
    queryClient.removeQueries({ queryKey: queryKeys.cart });
    queryClient.removeQueries({ queryKey: queryKeys.orders.all });
    queryClient.removeQueries({ queryKey: queryKeys.users.all });
    queryClient.removeQueries({ queryKey: queryKeys.favorites.all });
    queryClient.removeQueries({ queryKey: queryKeys.promoCodes.all });
    queryClient.removeQueries({ queryKey: queryKeys.stats.all });
    // Reviews carry is_own / my_review of the caller.
    void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all });
    // Admins may have seen inactive products.
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
  }, [queryClient]);

  const logout = useCallback(() => {
    tokenStore.set(null);
    setToken(null);
    clearUserData();
  }, [clearUserData]);

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      try {
        return await usersApi.getMe({ signal });
      } catch (error) {
        // 403 "Inactive user": the account was deactivated by an admin.
        if (error instanceof ApiError && error.status === 403 && tokenStore.get()) {
          logout();
          toast.error(error.message);
        }
        throw error;
      }
    },
    enabled: Boolean(token),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  /** Shared post-login flow: load the user with the new token, then switch the session to it. */
  const startSession = useCallback(
    async (accessToken: string): Promise<UserRead> => {
      const user = await usersApi.getMe({ token: accessToken });
      clearUserData();
      tokenStore.set(accessToken);
      queryClient.setQueryData(queryKeys.me, user);
      setToken(accessToken);
      return user;
    },
    [queryClient, clearUserData],
  );

  const login = useCallback(
    async (email: string, password: string): Promise<UserRead> => {
      const { access_token } = await authApi.login(email.trim(), password);
      return startSession(access_token);
    },
    [startSession],
  );

  const demoLogin = useCallback(
    async (role: DemoLoginRole): Promise<UserRead> => {
      const { access_token } = await authApi.demoLogin(role);
      return startSession(access_token);
    },
    [startSession],
  );

  const register = useCallback(
    async (data: UserCreate): Promise<UserRead> => {
      await authApi.register({ ...data, email: data.email.trim() });
      return login(data.email, data.password);
    },
    [login],
  );

  const updateToken = useCallback((next: string) => {
    tokenStore.set(next);
    setToken(next);
  }, []);

  const setUser = useCallback(
    (user: UserRead) => {
      queryClient.setQueryData(queryKeys.me, user);
    },
    [queryClient],
  );

  const refreshUser = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.me });
  }, [queryClient]);

  // Latest location for the unauthorized handler (without re-subscribing on every navigation).
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  // Global 401 handling.
  useEffect(
    () =>
      onUnauthorized(() => {
        if (!tokenStore.get()) return; // already logged out (parallel 401s)
        logout();
        toast.error(translate('errors.sessionExpired'));
        const { pathname, search } = locationRef.current;
        if (pathname !== '/login') navigate(loginPath(pathname + search), { replace: true });
      }),
    [logout, navigate, toast],
  );

  // Cross-tab sync of login/logout.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEYS.token) return;
      const next = tokenStore.reload();
      setToken(next);
      if (!next) clearUserData();
      else void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [clearUserData, queryClient]);

  // Proactive logout when the JWT expires while the tab is open.
  useEffect(() => {
    if (!token) return;
    const exp = getTokenExpiry(token);
    if (exp === null) return;
    const delay = exp - Date.now();
    // setTimeout max delay is ~24.8 days.
    if (delay > 2_147_483_647) return;
    const timer = window.setTimeout(() => {
      if (tokenStore.get() !== token) return;
      logout();
      toast.info(translate('errors.sessionExpired'));
    }, Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [token, logout, toast]);

  const user = token ? (meQuery.data ?? null) : null;
  let status: AuthStatus;
  if (!token) status = 'anonymous';
  else if (user) status = 'authenticated';
  else if (meQuery.isError) {
    const err = meQuery.error;
    status = err instanceof ApiError && (err.status === 401 || err.status === 403) ? 'anonymous' : 'error';
  } else status = 'loading';

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      status,
      isAuthenticated: status === 'authenticated',
      isAdmin: status === 'authenticated' && Boolean(user?.is_admin),
      isDemo: status === 'authenticated' && Boolean(user?.is_demo),
      isDemoAdmin: status === 'authenticated' && Boolean(user?.is_demo && user.is_admin),
      error: status === 'error' ? meQuery.error : null,
      login,
      demoLogin,
      register,
      logout,
      updateToken,
      setUser,
      refreshUser,
    }),
    [user, token, status, meQuery.error, login, demoLogin, register, logout, updateToken, setUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
