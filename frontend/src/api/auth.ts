import { request } from './client';
import type { MessageResponse, Token, UserCreate, UserRead } from './types';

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

/**
 * POST /auth/password-reset/request -> 202 with the same message whether or not the account exists.
 * Demo: no email is sent, the link is written to the server log. 429 (+ Retry-After) when rate-limited.
 */
export function requestPasswordReset(email: string, signal?: AbortSignal): Promise<MessageResponse> {
  return request<MessageResponse>('/auth/password-reset/request', {
    method: 'POST',
    json: { email: email.trim() },
    auth: false,
    signal,
  });
}

/**
 * POST /auth/password-reset/confirm -> 204. 400 "Invalid or expired password reset token".
 * All previously issued access tokens stop working afterwards.
 */
export function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  return request<void>('/auth/password-reset/confirm', {
    method: 'POST',
    json: { token, new_password: newPassword },
    auth: false,
  });
}
