/**
 * Test renderer with I18n, QueryClient, MemoryRouter, Toasts and injectable Auth/Cart state.
 *
 *   const { user, auth, cart } = renderWithProviders(<CartPage />, {
 *     route: '/cart',
 *     auth: 'customer',                       // 'anonymous' | 'customer' | 'admin' | 'demoCustomer' | 'demoAdmin' | Partial<AuthContextValue>
 *     cart: { items: [makeCartLine(products[0], 2)] },  // fake cart (vi.fn methods) or 'real'
 *   });
 *   await user.click(screen.getByRole('button', { name: 'Оформить заказ' }));
 *   expect(screen.getByTestId('location')).toHaveTextContent('/checkout');
 *
 * The UI language is Russian; pass { lang: 'en' } to render the English version.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { vi } from 'vitest';
import type { UserRead } from '../api/types';
import { AuthContext, type AuthContextValue } from '../auth/AuthContext';
import { CartContext, type CartContextValue, type CartLine } from '../cart/CartContext';
import { CartProvider } from '../cart/CartProvider';
import type { GuestCartItem } from '../cart/guestCart';
import { FavoritesContext, type FavoritesContextValue } from '../favorites/FavoritesContext';
import { FavoritesProvider } from '../favorites/FavoritesProvider';
import { I18nProvider, getLang, setLang, type Lang } from '../i18n';
import { ToastProvider } from '../ui/Toasts';
import { adminUser, customerUser, demoAdminUser, demoCustomerUser, token } from './fixtures';

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

export type FakeAuthPreset = 'anonymous' | 'customer' | 'admin' | 'demoCustomer' | 'demoAdmin';

const PRESET_USERS: Record<Exclude<FakeAuthPreset, 'anonymous'>, UserRead> = {
  customer: customerUser,
  admin: adminUser,
  demoCustomer: demoCustomerUser,
  demoAdmin: demoAdminUser,
};

/** A complete AuthContextValue with vi.fn() actions. */
export function createFakeAuth(input: FakeAuthPreset | Partial<AuthContextValue> = 'anonymous'): AuthContextValue {
  const overrides: Partial<AuthContextValue> =
    typeof input === 'string' ? (input === 'anonymous' ? {} : { user: PRESET_USERS[input] }) : input;
  const user: UserRead | null = overrides.user ?? null;
  const status = overrides.status ?? (user ? 'authenticated' : 'anonymous');
  return {
    user,
    token: user ? token : null,
    status,
    isAuthenticated: status === 'authenticated',
    isAdmin: status === 'authenticated' && Boolean(user?.is_admin),
    isDemo: status === 'authenticated' && Boolean(user?.is_demo),
    isDemoAdmin: status === 'authenticated' && Boolean(user?.is_demo && user.is_admin),
    error: null,
    login: vi.fn(async () => user ?? customerUser),
    demoLogin: vi.fn(async (role) => (role === 'admin' ? demoAdminUser : demoCustomerUser)),
    register: vi.fn(async () => user ?? customerUser),
    logout: vi.fn(),
    updateToken: vi.fn(),
    setUser: vi.fn(),
    refreshUser: vi.fn(async () => undefined),
    ...overrides,
  };
}

/** A complete CartContextValue with vi.fn() actions; totals derived from `items`. */
export function createFakeCart(overrides: Partial<CartContextValue> = {}): CartContextValue {
  const items: CartLine[] = overrides.items ?? [];
  const totalQuantity = items.reduce((a, i) => a + i.quantity, 0);
  const totalAmount = Math.round(items.reduce((a, i) => a + i.subtotal * 100, 0)) / 100;
  return {
    mode: 'guest',
    items,
    totalQuantity,
    totalAmount,
    isEmpty: items.length === 0,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    isMerging: false,
    isPending: () => false,
    getQuantity: (id) => items.find((i) => i.productId === id)?.quantity ?? 0,
    add: vi.fn(async () => ({ quantity: 1, added: 1, limited: false })),
    setQuantity: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    clear: vi.fn(async () => undefined),
    ...overrides,
  };
}

/** A complete FavoritesContextValue with a vi.fn() toggle; `isFavorite` derived from `ids`. */
export function createFakeFavorites(overrides: Partial<FavoritesContextValue> = {}): FavoritesContextValue {
  const ids = overrides.ids ?? [];
  return {
    mode: 'guest',
    ids,
    count: ids.length,
    isLoading: false,
    isMerging: false,
    isFavorite: (id) => ids.includes(id),
    isPending: () => false,
    toggle: vi.fn(async (id: number) => !ids.includes(id)),
    ...overrides,
  };
}

/** Renders the current location as text: screen.getByTestId('location'). */
export function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

export interface ProvidersOptions {
  /** UI language. Default "ru". */
  lang?: Lang;
  /** Initial URL. Default "/". */
  route?: string;
  /** Route pattern for `ui` (enables useParams), e.g. "/product/:slug". Default "*". */
  path?: string;
  /** Extra routes rendered next to `ui` (e.g. a target page). */
  extraRoutes?: ReactNode;
  auth?: FakeAuthPreset | Partial<AuthContextValue>;
  /** Fake cart overrides, or 'real' to use CartProvider (with the fake auth). */
  cart?: Partial<CartContextValue> | 'real';
  /** Guest items for the real CartProvider. */
  guestItems?: GuestCartItem[];
  /** Fake favorites overrides (default: none), or 'real' to use FavoritesProvider (with the fake auth). */
  favorites?: Partial<FavoritesContextValue> | 'real';
  /** Guest favorite ids for the real FavoritesProvider. */
  guestFavoriteIds?: number[];
  queryClient?: QueryClient;
}

type RenderProvidersOptions = ProvidersOptions & Omit<RenderOptions, 'wrapper' | 'queries'>;

/** Options with a fake cart (the default): the result's `cart` is the fake CartContextValue. */
export type FakeCartRenderOptions = Omit<RenderProvidersOptions, 'cart' | 'guestItems'> & {
  cart?: Partial<CartContextValue>;
};

/** Options with the real CartProvider: the result's `cart` is null (assert on the UI / API calls instead). */
export type RealCartRenderOptions = Omit<RenderProvidersOptions, 'cart'> & { cart: 'real' };

type RenderProvidersResult = ReturnType<typeof render> & {
  user: ReturnType<typeof userEvent.setup>;
  queryClient: QueryClient;
  auth: AuthContextValue;
  /** The fake favorites (null with favorites: 'real'). */
  favorites: FavoritesContextValue | null;
};

export function renderWithProviders(
  ui: ReactElement,
  options: RealCartRenderOptions,
): RenderProvidersResult & { cart: null };
export function renderWithProviders(
  ui: ReactElement,
  options?: FakeCartRenderOptions,
): RenderProvidersResult & { cart: CartContextValue };
export function renderWithProviders(
  ui: ReactElement,
  {
    lang = 'ru',
    route = '/',
    path = '*',
    extraRoutes,
    auth: authInput = 'anonymous',
    cart: cartInput = {},
    guestItems,
    favorites: favoritesInput = {},
    guestFavoriteIds,
    queryClient = createTestQueryClient(),
    ...renderOptions
  }: RenderProvidersOptions = {},
): RenderProvidersResult & { cart: CartContextValue | null } {
  if (getLang() !== lang) setLang(lang);
  const auth = createFakeAuth(authInput);
  const cart = cartInput === 'real' ? null : createFakeCart(cartInput);
  const favorites = favoritesInput === 'real' ? null : createFakeFavorites(favoritesInput);

  const favoritesLayer = (children: ReactNode) =>
    favorites ? (
      <FavoritesContext.Provider value={favorites}>{children}</FavoritesContext.Provider>
    ) : (
      <FavoritesProvider initialGuestIds={guestFavoriteIds}>{children}</FavoritesProvider>
    );

  const cartLayer = (children: ReactNode) =>
    cart ? (
      <CartContext.Provider value={cart}>{children}</CartContext.Provider>
    ) : (
      <CartProvider initialGuestItems={guestItems}>{children}</CartProvider>
    );

  const tree = (
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <ToastProvider>
            <AuthContext.Provider value={auth}>
              {cartLayer(
                favoritesLayer(
                  <>
                    <Routes>
                      <Route path={path} element={ui} />
                      {path !== '*' ? <Route path="*" element={null} /> : null}
                      {extraRoutes}
                    </Routes>
                    <LocationDisplay />
                  </>,
                ),
              )}
            </AuthContext.Provider>
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nProvider>
  );

  const result = render(tree, renderOptions);
  return { ...result, user: userEvent.setup(), queryClient, auth, cart, favorites };
}
