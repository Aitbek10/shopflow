import { request } from './client';
import type {
  AdminOrderListParams,
  OrderCreate,
  OrderListParams,
  OrderRead,
  OrderStatus,
  Page,
} from './types';

/**
 * POST /orders - checks out the WHOLE server cart -> 201 OrderRead (status "pending").
 * 400 "Cart is empty"; 409 stock problems / inactive products / pending-orders limit (3).
 */
export function createOrder(data: OrderCreate): Promise<OrderRead> {
  return request<OrderRead>('/orders', { method: 'POST', json: data });
}

/** GET /orders - the current user's orders (Page), optional status filter. */
export function listMyOrders(params: OrderListParams = {}, signal?: AbortSignal): Promise<Page<OrderRead>> {
  return request<Page<OrderRead>>('/orders', { query: params, signal });
}

/** GET /orders/{id} (own order; admins can read any). */
export function getOrder(id: number, signal?: AbortSignal): Promise<OrderRead> {
  return request<OrderRead>(`/orders/${id}`, { signal });
}

/** POST /orders/{id}/cancel - only while pending (409 otherwise). */
export function cancelOrder(id: number): Promise<OrderRead> {
  return request<OrderRead>(`/orders/${id}/cancel`, { method: 'POST' });
}

/** Admin: GET /orders/all (status, user_id filters). */
export function listAllOrders(
  params: AdminOrderListParams = {},
  signal?: AbortSignal,
): Promise<Page<OrderRead>> {
  return request<Page<OrderRead>>('/orders/all', { query: params, signal });
}

/** Admin: PATCH /orders/{id}/status - see ORDER_STATUS_TRANSITIONS in lib/orderStatus (409 otherwise). */
export function updateOrderStatus(id: number, status: OrderStatus): Promise<OrderRead> {
  return request<OrderRead>(`/orders/${id}/status`, { method: 'PATCH', json: { status } });
}
