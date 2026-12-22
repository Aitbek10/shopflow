import { lazy, type ComponentType } from 'react';
import { Route, Routes, useParams } from 'react-router';
import { RequireAdmin, RequireAuth } from './auth/guards';
import { AdminLayout } from './layout/AdminLayout';
import { AppLayout } from './layout/AppLayout';

// Storefront
const HomePage = lazy(() => import('./pages/storefront/HomePage'));
const CatalogPage = lazy(() => import('./pages/storefront/CatalogPage'));
const ProductPage = lazy(() => import('./pages/storefront/ProductPage'));
const NotFoundPage = lazy(() => import('./pages/storefront/NotFoundPage'));
const ComparePage = lazy(() => import('./pages/storefront/ComparePage'));
// Account
const CartPage = lazy(() => import('./pages/account/CartPage'));
const CheckoutPage = lazy(() => import('./pages/account/CheckoutPage'));
const LoginPage = lazy(() => import('./pages/account/LoginPage'));
const RegisterPage = lazy(() => import('./pages/account/RegisterPage'));
const ProfilePage = lazy(() => import('./pages/account/ProfilePage'));
const OrdersPage = lazy(() => import('./pages/account/OrdersPage'));
const OrderPage = lazy(() => import('./pages/account/OrderPage'));
const FavoritesPage = lazy(() => import('./pages/account/FavoritesPage'));
const ForgotPasswordPage = lazy(() => import('./pages/account/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/account/ResetPasswordPage'));
// Admin
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage'));
const AdminProductEditPage = lazy(() => import('./pages/admin/AdminProductEditPage'));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminStatsPage = lazy(() => import('./pages/admin/AdminStatsPage'));
const AdminPromoCodesPage = lazy(() => import('./pages/admin/AdminPromoCodesPage'));
const AdminReviewsPage = lazy(() => import('./pages/admin/AdminReviewsPage'));

/** Remounts the page when a URL param changes (fresh state per product/order). */
function KeyedByParam({ param, component: Page }: { param: string; component: ComponentType }) {
  const params = useParams();
  return <Page key={params[param] ?? '__none__'} />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="product/:slug" element={<KeyedByParam param="slug" component={ProductPage} />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        {/* Guests see the favorites kept in this browser. */}
        <Route path="account/favorites" element={<FavoritesPage />} />

        <Route element={<RequireAuth />}>
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="account" element={<ProfilePage />} />
          <Route path="account/orders" element={<OrdersPage />} />
          <Route path="account/orders/:id" element={<KeyedByParam param="id" component={OrderPage} />} />
        </Route>

        <Route path="admin" element={<RequireAdmin />}>
          <Route element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="products" element={<AdminProductsPage />} />
            <Route path="products/new" element={<KeyedByParam param="id" component={AdminProductEditPage} />} />
            <Route path="products/:id" element={<KeyedByParam param="id" component={AdminProductEditPage} />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="orders" element={<AdminOrdersPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="stats" element={<AdminStatsPage />} />
            <Route path="promo-codes" element={<AdminPromoCodesPage />} />
            <Route path="reviews" element={<AdminReviewsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
