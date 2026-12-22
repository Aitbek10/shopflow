import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense, lazy } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { tokenStore } from '../api/tokenStore';
import { I18nProvider } from '../i18n';
import { demo as ruDemo } from '../i18n/locales/ru/demo';
import { MAIN_ID } from '../lib/focusMain';
import LoginPage from '../pages/account/LoginPage';
import HomePage from '../pages/storefront/HomePage';
import { mockFetch } from '../test/fetchMock';
import { categories, demoAdminUser, demoCustomerUser, page, products, token } from '../test/fixtures';
import { LocationDisplay, createTestQueryClient, renderWithProviders } from '../test/renderWithProviders';
import { ToastProvider } from '../ui/Toasts';
import { useAuth } from './AuthContext';
import { AuthProvider } from './AuthProvider';
import { DemoLoginActions } from './DemoLoginActions';

const DEMO_CUSTOMER_LABEL = ruDemo.loginAsCustomer;
const DEMO_ADMIN_LABEL = ruDemo.loginAsAdmin;

const targets = (
  <>
    <Route path="/" element={<h1>Главная страница</h1>} />
    <Route path="/checkout" element={<h1>Страница оформления</h1>} />
    <Route path="/admin" element={<h1>Админка</h1>} />
  </>
);

function renderLogin(route: string, enabled: boolean, demoLogin = vi.fn(async () => demoCustomerUser)) {
  const api = mockFetch([{ path: '/auth/demo-login', body: { enabled } }]);
  const utils = renderWithProviders(<LoginPage />, { route, path: '/login', auth: { demoLogin }, extraRoutes: targets });
  return { api, demoLogin, ...utils };
}

const location = () => screen.getByTestId('location').textContent;

describe('Demo login on the login page', () => {
  it('is hidden when the backend has it switched off', async () => {
    const { api } = renderLogin('/login', false);
    await waitFor(() => expect(api.callsTo('GET', '/auth/demo-login')).toHaveLength(1));
    expect(screen.queryByRole('button', { name: DEMO_CUSTOMER_LABEL })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Быстрый демо-вход' })).not.toBeInTheDocument();
  });

  it('is hidden when the status request fails', async () => {
    const api = mockFetch([{ path: '/auth/demo-login', status: 500, body: { detail: 'boom' } }]);
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await waitFor(() => expect(api.callsTo('GET', '/auth/demo-login')).toHaveLength(1));
    expect(screen.queryByRole('button', { name: DEMO_CUSTOMER_LABEL })).not.toBeInTheDocument();
  });

  it('logs in as a personal demo shopper and returns to "next"', async () => {
    const { user, demoLogin } = renderLogin('/login?next=%2Fcheckout', true);
    const section = await screen.findByRole('region', { name: 'Быстрый демо-вход' });
    const customer = within(section).getByRole('button', { name: DEMO_CUSTOMER_LABEL });
    expect(customer).toHaveAccessibleDescription(/личный временный демо-аккаунт/);
    expect(within(section).getByRole('button', { name: DEMO_ADMIN_LABEL })).toHaveAccessibleDescription(
      /ничего нельзя изменить/,
    );

    await user.click(customer);
    expect(demoLogin).toHaveBeenCalledWith('customer');
    expect(await screen.findByRole('heading', { name: 'Страница оформления' })).toBeInTheDocument();
    expect(location()).toBe('/checkout');
    expect(screen.getByText('Вы вошли как демо-покупатель')).toBeInTheDocument();
  });

  it('opens the read-only demo admin', async () => {
    const { user, demoLogin } = renderLogin('/login', true, vi.fn(async () => demoAdminUser));
    await user.click(await screen.findByRole('button', { name: DEMO_ADMIN_LABEL }));
    expect(demoLogin).toHaveBeenCalledWith('admin');
    expect(await screen.findByRole('heading', { name: 'Админка' })).toBeInTheDocument();
    expect(screen.getByText('Демо-админка открыта в режиме просмотра')).toBeInTheDocument();
  });

  it('opens the admin panel, not the home page, while the admin code is still loading', async () => {
    mockFetch([
      { method: 'GET', path: '/auth/demo-login', body: { enabled: true } },
      { method: 'POST', path: '/auth/demo-login', body: { access_token: token, token_type: 'bearer' } },
      { path: '/users/me', body: demoAdminUser },
    ]);
    // As in routes.tsx: the page is a lazy chunk, so the navigation is not finished at once.
    const LazyAdmin = lazy(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { default: () => <h1>Админка</h1> };
    });
    render(
      <I18nProvider>
        <QueryClientProvider client={createTestQueryClient()}>
          <MemoryRouter initialEntries={['/login']}>
            <ToastProvider>
              <AuthProvider>
                <Suspense fallback={<p>Загрузка</p>}>
                  <Routes>
                    <Route path="/" element={<h1>Главная страница</h1>} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/admin" element={<LazyAdmin />} />
                  </Routes>
                </Suspense>
                <LocationDisplay />
              </AuthProvider>
            </ToastProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nProvider>,
    );
    await userEvent.setup().click(await screen.findByRole('button', { name: DEMO_ADMIN_LABEL }));
    expect(await screen.findByRole('heading', { level: 1, name: /Админка|Главная страница/ })).toHaveTextContent('Админка');
    expect(location()).toBe('/admin');
  });

  it('shows a loading state and then the error (rate limit)', async () => {
    let reject: (e: unknown) => void = () => undefined;
    const demoLogin = vi.fn(
      () =>
        new Promise<typeof demoCustomerUser>((_, r) => {
          reject = r;
        }),
    );
    const { user } = renderLogin('/login', true, demoLogin);
    await user.click(await screen.findByRole('button', { name: DEMO_CUSTOMER_LABEL }));
    expect(screen.getByRole('button', { name: /Создаём демо-аккаунт/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: DEMO_ADMIN_LABEL })).toBeDisabled();

    reject(new ApiError({ status: 429, detail: 'Too many requests', retryAfter: 30 }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Повторите через/);
    expect(screen.getByRole('button', { name: DEMO_CUSTOMER_LABEL })).toBeEnabled();
    expect(location()).toBe('/login');
  });

  it('translates "Demo login is disabled"', async () => {
    const demoLogin = vi.fn(async () => {
      throw new ApiError({ status: 404, detail: 'Demo login is disabled' });
    });
    const { user } = renderLogin('/login', true, demoLogin);
    await user.click(await screen.findByRole('button', { name: DEMO_CUSTOMER_LABEL }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Быстрый демо-вход сейчас выключен');
  });
});

describe('Demo login on the home page', () => {
  it('offers both actions in "О проекте" for anonymous visitors only', async () => {
    mockFetch([
      { path: '/auth/demo-login', body: { enabled: true } },
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    const { unmount } = renderWithProviders(<HomePage />);
    const about = screen.getByRole('region', { name: 'О проекте' });
    expect(await within(about).findByRole('button', { name: DEMO_CUSTOMER_LABEL })).toBeInTheDocument();
    expect(within(about).getByRole('button', { name: DEMO_ADMIN_LABEL })).toBeInTheDocument();
    unmount();

    renderWithProviders(<HomePage />, { auth: 'customer' });
    await screen.findByRole('region', { name: 'О проекте' });
    expect(screen.queryByRole('button', { name: DEMO_CUSTOMER_LABEL })).not.toBeInTheDocument();
  });
});

describe('Focus after a demo login', () => {
  it('goes to the page content, because the pressed button disappears', async () => {
    mockFetch([
      { method: 'GET', path: '/auth/demo-login', body: { enabled: true } },
      { method: 'POST', path: '/auth/demo-login', body: { access_token: token, token_type: 'bearer' } },
      { path: '/users/me', body: demoCustomerUser },
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    render(
      <I18nProvider>
        <QueryClientProvider client={createTestQueryClient()}>
          <MemoryRouter>
            <ToastProvider>
              <AuthProvider>
                <main id={MAIN_ID} tabIndex={-1}>
                  <DemoLoginActions />
                  <LocationDisplay />
                </main>
              </AuthProvider>
            </ToastProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: DEMO_CUSTOMER_LABEL }));
    expect(await screen.findByText('Вы вошли как демо-покупатель')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });
});

describe('AuthProvider.demoLogin', () => {
  function Probe() {
    const auth = useAuth();
    return (
      <div>
        <p data-testid="user">{auth.user?.email ?? '-'}</p>
        <p data-testid="demo">{`${auth.isDemo}/${auth.isDemoAdmin}`}</p>
        <button onClick={() => void auth.demoLogin('admin').catch(() => undefined)}>demo admin</button>
      </div>
    );
  }

  it('posts the role, stores the token and loads the demo user', async () => {
    const api = mockFetch([
      { method: 'POST', path: '/auth/demo-login', body: { access_token: token, token_type: 'bearer' } },
      { path: '/users/me', body: demoAdminUser },
    ]);
    render(
      <I18nProvider>
        <QueryClientProvider client={createTestQueryClient()}>
          <MemoryRouter>
            <ToastProvider>
              <AuthProvider>
                <Routes>
                  <Route path="/" element={<Probe />} />
                </Routes>
                <LocationDisplay />
              </AuthProvider>
            </ToastProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nProvider>,
    );
    await userEvent.click(screen.getByText('demo admin'));
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent(demoAdminUser.email));
    expect(screen.getByTestId('demo')).toHaveTextContent('true/true');
    const post = api.callsTo('POST', '/auth/demo-login')[0];
    expect(post.body).toEqual({ role: 'admin' });
    expect(post.headers.authorization).toBeUndefined();
    expect(tokenStore.get()).toBe(token);
  });
});
