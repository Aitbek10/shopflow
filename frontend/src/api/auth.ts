import { request } from './client';
import type { Token, UserCreate, UserRead } from './types';

/** POST /auth/register -> 201 UserRead. 409 "Email already registered". */
export function register(data: UserCreate, signal?: AbortSignal): Promise<UserRead> {
  return request<UserRead>('/auth/register', { method: 'POST', json: data, auth: false, signal });
}

/**
 * POST /auth/login (OAuth2 password form: username=<email>, password).
 * 401 "Incorrect email or password", 403 "Inactive user", 429 (+ Retry-After) after repeated failures.
 */
export function login(email: string, password: string, signal?: AbortSignal): Promise<Token> {
  return request<Token>('/auth/login', {
    method: 'POST',
    form: { username: email, password },
    auth: false,
    signal,
  });
}
