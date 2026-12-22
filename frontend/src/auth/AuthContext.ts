import { createContext, useContext } from 'react';
import type { DemoLoginRole, UserCreate, UserRead } from '../api/types';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'error';

export interface AuthContextValue {
  user: UserRead | null;
  token: string | null;
  /** loading: token present, /users/me in flight; error: /users/me failed (network/5xx). */
  status: AuthStatus;
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** Logged in with a one-click demo account (temporary demo shopper or the demo admin). */
  isDemo: boolean;
  /** The shared READ-ONLY demo admin: every change is refused by the backend. */
  isDemoAdmin: boolean;
  /** Error of the /users/me request when status === 'error'. */
  error: unknown;
  /** OAuth2 form login -> stores the token, loads /users/me. Throws ApiError (401/403/429...). */
  login: (email: string, password: string) => Promise<UserRead>;
  /**
   * One-click demo login (POST /auth/demo-login), then the same flow as `login` (token, /users/me,
   * guest cart and favorites merged). Throws ApiError (404 disabled, 429 with retryAfter...).
   */
  demoLogin: (role: DemoLoginRole) => Promise<UserRead>;
  /** Registers then logs in automatically. Throws ApiError (409 "Email already registered", 422...). */
  register: (data: UserCreate) => Promise<UserRead>;
  /** Clears the token and all user-specific query cache. */
  logout: () => void;
  /** Store a new token (PATCH /users/me with a password change returns one). */
  updateToken: (token: string) => void;
  /** Replace the cached current user (after PATCH /users/me). */
  setUser: (user: UserRead) => void;
  /** Re-fetch /users/me. */
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
