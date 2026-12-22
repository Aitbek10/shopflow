import { ORDER_STATUSES, type OrderStatus } from '../api/types';
import { getLang, messageText, msg, translateTo, type Lang, type Message } from '../i18n';

export type StatusTone = 'amber' | 'teal' | 'blue' | 'green' | 'gray';

export const ORDER_STATUS_TONES: Record<OrderStatus, StatusTone> = {
  pending: 'amber',
  paid: 'teal',
  shipped: 'blue',
  delivered: 'green',
  cancelled: 'gray',
};

/** Mirrors ORDER_STATUS_TRANSITIONS in app/models/order.py (admin PATCH /orders/{id}/status). */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

/** Status name as a translatable message; an unknown status is returned as is. */
export function orderStatusText(status: string): Message | string {
  const normalized = normalizeStatus(status);
  return isOrderStatus(normalized) ? msg(`orderStatus.${normalized}`) : status;
}

/** Status name in the given (default: current) language; an unknown status is returned as is. */
export function orderStatusLabel(status: string, lang: Lang = getLang()): string {
  const text = orderStatusText(status);
  return typeof text === 'string' ? text : messageText(text, lang);
}

export function allowedTransitions(status: OrderStatus): readonly OrderStatus[] {
  return ORDER_STATUS_TRANSITIONS[status];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

/** Customers may cancel only pending orders (POST /orders/{id}/cancel). */
export function canCustomerCancel(status: OrderStatus): boolean {
  return status === 'pending';
}

/** Accepts "pending" as well as "OrderStatus.PENDING". */
export function normalizeStatus(value: string): string {
  return value.replace(/^OrderStatus\./, '').toLowerCase();
}

/** Options of a status select/filter in the given (default: current) language. */
export function orderStatusOptions(lang: Lang = getLang()): { value: OrderStatus; label: string }[] {
  return ORDER_STATUSES.map((value) => ({ value, label: translateTo(lang, `orderStatus.${value}`) }));
}
