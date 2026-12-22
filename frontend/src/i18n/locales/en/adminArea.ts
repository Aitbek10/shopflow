import type { TranslationOf } from '../../types';
import type { ruAdminArea } from '../ru/adminArea';
import { admin } from './admin';
import { adminDashboard } from './adminDashboard';
import { adminStats } from './adminStats';
import { adminProducts } from './adminProducts';
import { adminCategories } from './adminCategories';
import { adminOrders } from './adminOrders';
import { adminUsers } from './adminUsers';
import { adminPromos } from './adminPromos';
import { adminReviews } from './adminReviews';

/** English texts of the admin area: every namespace mirrors its Russian file (checked by the types). */
export const enAdminArea: { readonly [N in keyof typeof ruAdminArea]: TranslationOf<(typeof ruAdminArea)[N]> } = {
  admin,
  adminDashboard,
  adminStats,
  adminProducts,
  adminCategories,
  adminOrders,
  adminUsers,
  adminPromos,
  adminReviews,
};
