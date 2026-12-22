/**
 * Fetch wrapper for the ShopFlow REST API (same origin, base "/api/v1").
 *
 * - JSON and application/x-www-form-urlencoded bodies
 * - Authorization: Bearer <token> from tokenStore (unless `auth: false`)
 * - Throws ApiError with a ready `message` in the UI language, raw `detail`, `fieldErrors` (422) and `retryAfter` (429)
 * - On 401 for a request that carried a token, emits the global "unauthorized" event
 */
import { messageText, translate, type Message } from '../i18n';
import { detailMessage, statusMessage, validationMessage } from '../lib/errors';
import { formatRetryAfter } from '../lib/format';
import { emitUnauthorized } from './events';
import { tokenStore } from './tokenStore';
import type { ValidationErrorItem } from './types';

export const API_BASE = '/api/v1';

export type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue | QueryValue[]>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: QueryParams | object;
  /** JSON body. */
  json?: unknown;
  /** application/x-www-form-urlencoded body. */
  form?: Record<string, string | number | boolean | null | undefined>;
  /** Raw body (e.g. an image file) sent with `contentType`. */
  body?: Blob;
  /** Content-Type of a raw `body` (defaults to the Blob's own type). */
  contentType?: string;
  signal?: AbortSignal;
  /** Attach the bearer token when present (default true). */
  auth?: boolean;
  /** Explicit token (overrides the store), e.g. right after login. */
  token?: string | null;
  headers?: Record<string, string>;
}

export interface ApiErrorInit {
  status: number;
  detail?: unknown;
  method?: string;
  path?: string;
  retryAfter?: number | null;
  /** Overrides the message built from status and detail. */
  message?: string | Message;
  cause?: unknown;
}

export class ApiError extends Error {
  /** HTTP status; 0 for network errors / aborted requests. */
  readonly status: number;
  /** Raw `detail` from the response body (string, validation array, or undefined). */
  readonly detail: unknown;
  /** Field -> translatable message (from 422 `loc`); forms keep these to follow a language switch. */
  readonly fieldMessages: Readonly<Record<string, Message>>;
  /** Seconds to wait (429 Retry-After), or null. */
  readonly retryAfter: number | null;
  readonly method: string;
  readonly path: string;
  private readonly customMessage: string | Message | undefined;

  constructor(init: ApiErrorInit) {
    // No own `message`: the getter below builds it in the current UI language.
    super(undefined, init.cause === undefined ? undefined : { cause: init.cause });
    this.name = 'ApiError';
    this.status = init.status;
    this.detail = init.detail;
    this.fieldMessages = extractFieldMessages(init.detail);
    this.retryAfter = init.retryAfter ?? null;
    this.method = init.method ?? 'GET';
    this.path = init.path ?? '';
    this.customMessage = init.message;
  }

  /** Friendly text in the current UI language. */
  override get message(): string {
    const custom = this.customMessage;
    if (custom !== undefined) return typeof custom === 'string' ? custom : messageText(custom);
    return buildMessage(this.status, this.detail, this.fieldErrors, this.retryAfter);
  }

  /** Field -> text in the current UI language, e.g. { email: "Введите корректный email." }. */
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries(
      Object.entries(this.fieldMessages ?? {}).map(([field, message]) => [field, messageText(message)]),
    );
  }

  /** The raw detail if it is a plain string (useful for matching specific backend errors). */
  get detailText(): string | null {
    return typeof this.detail === 'string' ? this.detail : null;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }

  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }

  get hasFieldErrors(): boolean {
    return Object.keys(this.fieldMessages).length > 0;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Message in the current UI language for any thrown value (ApiError or not). */
export function errorMessage(error: unknown, fallback?: string): string {
  if (error instanceof ApiError) return error.message;
  return fallback ?? translate('errors.generic');
}

function isValidationArray(detail: unknown): detail is ValidationErrorItem[] {
  return (
    Array.isArray(detail) &&
    detail.every((d) => d && typeof d === 'object' && Array.isArray((d as ValidationErrorItem).loc))
  );
}

const LOC_ROOTS = new Set(['body', 'query', 'path', 'header', 'cookie']);

/** Maps 422 `loc` arrays to field keys: ["body","email"] -> "email"; ["body","items",0,"qty"] -> "items.0.qty". */
export function locToField(loc: (string | number)[]): string {
  const parts = loc.length > 1 && LOC_ROOTS.has(String(loc[0])) ? loc.slice(1) : loc;
  return parts.map(String).join('.');
}

function extractFieldMessages(detail: unknown): Record<string, Message> {
  const result: Record<string, Message> = {};
  if (!isValidationArray(detail)) return result;
  for (const item of detail) {
    const key = locToField(item.loc);
    if (!key || key in result) continue;
    result[key] = validationMessage(item);
  }
  return result;
}

function buildMessage(
  status: number,
  detail: unknown,
  fieldErrors: Record<string, string>,
  retryAfter: number | null,
): string {
  if (status === 0) return messageText(statusMessage(status));
  const known = typeof detail === 'string' ? detailMessage(detail) : null;
  let message = messageText(known ?? statusMessage(status));
  if (isValidationArray(detail)) {
    const texts = Object.values(fieldErrors);
    message = translate('errors.validation');
    if (texts.length === 1) message = `${message} ${texts[0]}`;
  }
  if (status === 429 && retryAfter && retryAfter > 0) {
    message = `${message.replace(/\.$/, '')}. ${translate('common.retryIn', { wait: formatRetryAfter(retryAfter) })}`;
  }
  return message;
}

/** Parses Retry-After (delta-seconds or HTTP-date) into seconds. */
export function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

export function buildQuery(query?: QueryParams | object): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, raw] of Object.entries(query as QueryParams)) {
    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      if (value === undefined || value === null || value === '') continue;
      params.append(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function apiUrl(path: string, query?: QueryParams | object): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}${buildQuery(query)}`;
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  const type = response.headers.get('content-type') ?? '';
  if (type.includes('json') || /^[[{]/.test(text.trim())) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }
  return text;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  let body: BodyInit | undefined;

  if (options.form !== undefined) {
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(options.form)) {
      if (v !== undefined && v !== null) form.append(k, String(v));
    }
    body = form;
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  } else if (options.json !== undefined) {
    body = JSON.stringify(options.json);
    headers['Content-Type'] = 'application/json';
  } else if (options.body !== undefined) {
    body = options.body;
    const type = options.contentType ?? options.body.type;
    if (type) headers['Content-Type'] = type;
  }

  const token = options.auth === false ? null : (options.token ?? tokenStore.get());
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(apiUrl(path, options.query), {
      method,
      headers,
      body,
      signal: options.signal,
      credentials: 'same-origin',
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    throw new ApiError({ status: 0, method, path, cause });
  }

  const data = await readBody(response).catch(() => undefined);

  if (!response.ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data
        ? (data as { detail: unknown }).detail
        : typeof data === 'string' && data.length < 500
          ? data
          : undefined;
    const error = new ApiError({
      status: response.status,
      detail,
      method,
      path,
      retryAfter: parseRetryAfter(response.headers.get('Retry-After')),
    });
    if (response.status === 401 && token) emitUnauthorized({ method, path });
    throw error;
  }

  return data as T;
}

