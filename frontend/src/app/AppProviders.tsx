import type { ReactNode } from 'react';
import { AuthProvider } from '../auth/AuthProvider';
import { CartProvider } from '../cart/CartProvider';
import { ToastProvider } from '../ui/Toasts';

/** Toast -> Auth -> Cart providers. Must be inside QueryClientProvider and a Router. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <CartProvider>{children}</CartProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
