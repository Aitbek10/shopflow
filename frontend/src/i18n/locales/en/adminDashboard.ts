import type { TranslationOf } from '../../types';
import type { adminDashboard as ru } from '../ru/adminDashboard';

export const adminDashboard: TranslationOf<typeof ru> = {
  description: 'A summary of the ShopFlow demo store.',
  notice:
    'This is the admin panel of a learning pet project: products are fictional, payments are not accepted, orders are not delivered.',
  // figures
  figures: 'Key figures',
  products: 'Products',
  productsNote: 'including hidden ones',
  outOfStockNote: 'zero stock',
  categories: 'Categories',
  orders: 'Orders',
  pendingNote: 'awaiting payment: {number}',
  users: 'Users',
  // revenue
  salesTitle: 'Revenue for the last {days} days',
  salesMore: 'Detailed statistics',
  salesSummary: 'Revenue: {revenue} · {orders}',
  noSales: 'No orders in the last {days} days',
  noSalesText: 'The revenue chart will appear once demo orders are placed and paid in the store.',
  // orders
  recentOrders: 'Recent orders',
  noOrdersText: 'Demo orders will appear once shoppers place them in the store.',
  openOrder: 'Open order {number}',
};
