import { request } from './client';
import type { SalesStats, StatsPeriod } from './types';

/** Admin: GET /stats/sales?days=7|30|90 (UTC days, today included). */
export function getSalesStats(days: StatsPeriod = 30, signal?: AbortSignal): Promise<SalesStats> {
  return request<SalesStats>('/stats/sales', { query: { days }, signal });
}
