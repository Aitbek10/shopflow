import { request } from './client';
import type {
  Page,
  UserAdminUpdate,
  UserListParams,
  UserMeUpdated,
  UserRead,
  UserUpdate,
} from './types';

/** GET /users/me */
export function getMe(options: { signal?: AbortSignal; token?: string } = {}): Promise<UserRead> {
  return request<UserRead>('/users/me', { signal: options.signal, token: options.token });
}

/**
 * PATCH /users/me. Changing the password requires `current_password` (400 if wrong);
 * the response then carries a NEW access_token (old tokens are revoked) - store it!
 */
export function updateMe(data: UserUpdate): Promise<UserMeUpdated> {
  return request<UserMeUpdated>('/users/me', { method: 'PATCH', json: data });
}

/** Admin: GET /users (Page). */
export function listUsers(params: UserListParams = {}, signal?: AbortSignal): Promise<Page<UserRead>> {
  return request<Page<UserRead>>('/users', { query: params, signal });
}

/** Admin: GET /users/{id} */
export function getUser(id: number, signal?: AbortSignal): Promise<UserRead> {
  return request<UserRead>(`/users/${id}`, { signal });
}

/** Admin: PATCH /users/{id}. 400 when an admin tries to deactivate/demote themselves. */
export function updateUser(id: number, data: UserAdminUpdate): Promise<UserRead> {
  return request<UserRead>(`/users/${id}`, { method: 'PATCH', json: data });
}
