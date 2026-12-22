import { admin } from './admin';
import { adminDashboard } from './adminDashboard';
import { adminStats } from './adminStats';
import { adminProducts } from './adminProducts';
import { adminCategories } from './adminCategories';
import { adminOrders } from './adminOrders';
import { adminUsers } from './adminUsers';
import { adminPromos } from './adminPromos';
import { adminReviews } from './adminReviews';

/** Namespaces of the admin area. They are loaded together with the admin pages (i18n/admin.ts). */
export const ruAdminArea = {
  admin,
  adminDashboard,
  adminStats,
  adminProducts,
  adminCategories,
  adminOrders,
  adminUsers,
  adminPromos,
  adminReviews,
} as const;
