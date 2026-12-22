import type { TranslationOf } from '../../types';
import type { adminStats as ru } from '../ru/adminStats';

export const adminStats: TranslationOf<typeof ru> = {
  title: 'Sales statistics',
  description: 'Demo data: the revenue comes from demo orders, there are no real payments.',
  period: 'Period',
  days: { one: '{count} day', other: '{count} days' },
  refreshing: 'Updating…',
  loading: 'Loading statistics…',
  loadError: 'Could not load the statistics',
  range: '{from} – {to} (UTC days, including today)',
  // figures
  figures: 'Figures for the period',
  revenue: 'Revenue',
  revenueNote: 'paid orders, after discounts',
  orders: 'Orders',
  ordersNote: 'cancelled ones excluded',
  averageOrder: 'Average order',
  cancelled: 'Cancelled',
  // no orders
  empty: 'No orders in this period',
  emptyText: 'Place a demo order in the store or choose another period, and the charts will appear here.',
  showPeriod: 'Show {period}',
  // charts
  ordersSeries: 'Orders',
  chartLabel: '{title}: chart by day',
  chartHint: 'The left and right arrow keys move between days, Home and End go to the first and the last day.',
  byDay: '{title} by day',
  day: 'Day',
  showTable: 'Show as a table',
  hideTable: 'Hide the table',
  seriesPeriod: '{from} – {to}',
  seriesNoDays: '{title}: no data.',
  seriesEmpty: '{title} by day, {period}: no data for the period.',
  seriesSummary: '{title} by day, {period}. Total: {total}. Highest: {max}, {day}.',
  // by status
  byStatus: 'Orders by status',
  share: '{percent}%',
  statusTotal: 'Total for the period: {orders}.',
  // top products
  top: 'Top 5 products',
  topCaption: 'Top 5 products by revenue',
  topNote: 'Revenue at product prices, before promo code discounts.',
  colSold: 'Units sold',
  deletedProduct: '(deleted)',
  noSales: 'No sales yet',
  noSalesText: 'Products will appear here once demo orders are paid.',
};
