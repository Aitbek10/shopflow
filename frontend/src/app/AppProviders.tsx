import type { ReactNode } from 'react';
import { AuthProvider } from '../auth/AuthProvider';
import { CartProvider } from '../cart/CartProvider';
import { FavoritesProvider } from '../favorites/FavoritesProvider';
import { ToastProvider } from '../ui/Toasts';

/** Toast -> Auth -> Cart -> Favorites providers. Must be inside QueryClientProvider and a Router. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>{children}</FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
