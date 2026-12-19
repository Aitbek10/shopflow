import { ORDER_STATUSES, type OrderStatus } from '../api/types';

export type StatusTone = 'amber' | 'teal' | 'blue' | 'green' | 'gray';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Ожидает оплаты',
  paid: 'Оплачен',
  shipped: 'Отправлен',
  delivered: 'Доставлен',
  cancelled: 'Отменён',
};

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

/** Labels for the admin action buttons that move an order to the given status. */
export const ORDER_STATUS_ACTION_LABELS: Record<OrderStatus, string> = {
  pending: 'Вернуть в ожидание',
  paid: 'Отметить оплаченным',
  shipped: 'Отметить отправленным',
  delivered: 'Отметить доставленным',
  cancelled: 'Отменить заказ',
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

export function orderStatusLabel(status: string): string {
  const normalized = normalizeStatus(status);
  return isOrderStatus(normalized) ? ORDER_STATUS_LABELS[normalized] : status;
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

export const ORDER_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = ORDER_STATUSES.map(
  (value) => ({ value, label: ORDER_STATUS_LABELS[value] }),
);
