import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { emitUnauthorized } from '../api/events';
import { tokenStore } from '../api/tokenStore';
import { I18nProvider } from '../i18n';
import { STORAGE_KEYS } from '../lib/storage';
import { mockFetch } from '../test/fetchMock';
import { customerUser, token } from '../test/fixtures';
import { LocationDisplay, createTestQueryClient } from '../test/renderWithProviders';
import { ToastProvider } from '../ui/Toasts';
import { useAuth } from './AuthContext';
import { AuthProvider } from './AuthProvider';
import { RequireAuth } from './guards';

function Probe() {
  const auth = useAuth();
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      <p data-testid="user">{auth.user?.email ?? '-'}</p>
      <button onClick={() => void auth.login('fe-test-customer@example.com', 'password123')}>login</button>
      <button onClick={auth.logout}>logout</button>
    </div>
  );
}

function renderAuth(route = '/') {
  return render(
    <I18nProvider>
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter initialEntries={[route]}>
          <ToastProvider>
            <AuthProvider>
              <Routes>
                <Route path="/" element={<Probe />} />
                <Route path="/login" element={<p>login page</p>} />
                <Route element={<RequireAuth />}>
                  <Route path="/account" element={<Probe />} />
                </Route>
              </Routes>
              <LocationDisplay />
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nProvider>,
  );
}

describe('AuthProvider', () => {
  it('logs in with the form endpoint, stores the token and loads the user', async () => {
    const api = mockFetch([
      { method: 'POST', path: '/auth/login', body: { access_token: token, token_type: 'bearer' } },
      { path: '/users/me', body: customerUser },
    ]);
    renderAuth();
    expect(screen.getByTestId('status')).toHaveTextContent('anonymous');
    await userEvent.click(screen.getByText('login'));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    expect(screen.getByTestId('user')).toHaveTextContent(customerUser.email);
    expect(window.localStorage.getItem(STORAGE_KEYS.token)).toBe(token);
    expect(api.callsTo('GET', '/users/me')[0].headers.authorization).toBe(`Bearer ${token}`);

    await userEvent.click(screen.getByText('logout'));
    expect(screen.getByTestId('status')).toHaveTextContent('anonymous');
    expect(window.localStorage.getItem(STORAGE_KEYS.token)).toBeNull();
  });

  it('restores the session from localStorage', async () => {
    tokenStore.set(token);
    mockFetch([{ path: '/users/me', body: customerUser }]);
    renderAuth();
    expect(screen.getByTestId('status')).toHaveTextContent('loading');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
  });

  it('RequireAuth redirects anonymous users to /login?next=', async () => {
    renderAuth('/account?tab=1');
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/login?next=%2Faccount%3Ftab%3D1'),
    );
  });

  it('handles the global unauthorized event: logout, toast, redirect', async () => {
    tokenStore.set(token);
    mockFetch([{ path: '/users/me', body: customerUser }]);
    renderAuth('/account');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    act(() => emitUnauthorized({ method: 'GET', path: '/cart' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login?next=%2Faccount'));
    expect(screen.getByText('Сессия истекла, войдите снова')).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
  });
});
