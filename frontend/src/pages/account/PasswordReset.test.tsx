import { screen, waitFor } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { DEMO_RESET_EMAIL_NOTE } from '../../lib/demo';
import { mockFetch } from '../../test/fetchMock';
import { renderWithProviders } from '../../test/renderWithProviders';
import ForgotPasswordPage from './ForgotPasswordPage';
import LoginPage from './LoginPage';
import ResetPasswordPage from './ResetPasswordPage';

const RESET_OK = {
  detail:
    'If an active account with this email exists, a password reset link has been created. Demo: no email is sent, the link is written to the server log.',
};
const TOKEN = 'a'.repeat(43);
const location = () => screen.getByTestId('location').textContent;

describe('Forgot password', () => {
  it('links from the login page and carries the typed email in router state (not the URL)', async () => {
    const { user } = renderWithProviders(<LoginPage />, {
      route: '/login',
      path: '/login',
      extraRoutes: <Route path="/forgot-password" element={<ForgotPasswordPage />} />,
    });
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'someone@example.com');
    await user.click(screen.getByRole('link', { name: 'Забыли пароль?' }));
    expect(location()).toBe('/forgot-password');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue('someone@example.com');
  });

  it('always shows the same confirmation with the demo note', async () => {
    const api = mockFetch([{ method: 'POST', path: '/auth/password-reset/request', status: 202, body: RESET_OK }]);
    const { user } = renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password' });
    expect(screen.getByText(DEMO_RESET_EMAIL_NOTE)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Получить ссылку' }));
    expect(screen.getByText('Введите email.')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);

    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'nobody@example.com');
    await user.click(screen.getByRole('button', { name: 'Получить ссылку' }));
    expect(await screen.findByText(/Если аккаунт с таким email существует/)).toBeInTheDocument();
    expect(screen.getByText(DEMO_RESET_EMAIL_NOTE)).toBeInTheDocument();
    expect(api.callsTo('POST', '/auth/password-reset/request')[0].body).toEqual({ email: 'nobody@example.com' });
  });

  it('handles the rate limit with a countdown', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/auth/password-reset/request',
        status: 429,
        headers: { 'Retry-After': '120' },
        body: { detail: 'Too many requests, please try again later' },
      },
    ]);
    const { user } = renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password' });
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'user@example.com');
    await user.click(screen.getByRole('button', { name: 'Получить ссылку' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Слишком много запросов');
    expect(screen.getByRole('button', { name: /Повторите через 2 мин\./ })).toBeDisabled();
  });
});

describe('Reset password', () => {
  function renderReset(route = `/reset-password?token=${TOKEN}`, auth: 'anonymous' | 'customer' = 'anonymous') {
    return renderWithProviders(<ResetPasswordPage />, {
      route,
      path: '/reset-password',
      auth,
      extraRoutes: (
        <>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<h1>Запрос ссылки</h1>} />
        </>
      ),
    });
  }

  it('explains a missing token', () => {
    renderReset('/reset-password');
    expect(screen.getByText('Ссылка неполная')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Запросить новую ссылку' })).toHaveAttribute('href', '/forgot-password');
  });

  it('validates like registration, then saves and sends the user to the login page', async () => {
    const api = mockFetch([{ method: 'POST', path: '/auth/password-reset/confirm', status: 204 }]);
    const { user, auth } = renderReset(undefined, 'customer');
    const password = screen.getByLabelText(/^Новый пароль/, { selector: 'input' });
    const confirm = screen.getByLabelText(/^Повторите пароль/, { selector: 'input' });

    await user.type(password, 'short');
    await user.click(screen.getByRole('button', { name: 'Сохранить пароль' }));
    expect(screen.getByText('Не менее 8 символов.')).toBeInTheDocument();

    await user.clear(password);
    await user.type(password, 'new-password-1');
    await user.type(confirm, 'new-password-2');
    await user.click(screen.getByRole('button', { name: 'Сохранить пароль' }));
    expect(screen.getByText('Пароли не совпадают.')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);

    await user.clear(confirm);
    await user.type(confirm, 'new-password-1');
    await user.click(screen.getByRole('button', { name: 'Сохранить пароль' }));
    await waitFor(() => expect(location()).toBe('/login'));
    expect(api.callsTo('POST', '/auth/password-reset/confirm')[0].body).toEqual({
      token: TOKEN,
      new_password: 'new-password-1',
    });
    // Old tokens are revoked by the backend: the local session is dropped too.
    expect(auth.logout).toHaveBeenCalled();
  });

  it('shows the success notice on the login page', async () => {
    mockFetch([{ method: 'POST', path: '/auth/password-reset/confirm', status: 204 }]);
    const { user } = renderReset();
    await user.type(screen.getByLabelText(/^Новый пароль/, { selector: 'input' }), 'new-password-1');
    await user.type(screen.getByLabelText(/^Повторите пароль/, { selector: 'input' }), 'new-password-1');
    await user.click(screen.getByRole('button', { name: 'Сохранить пароль' }));
    expect(await screen.findByText('Пароль изменён')).toBeInTheDocument();
    expect(screen.getByText('Войдите с новым паролем.')).toBeInTheDocument();
  });

  it('handles an invalid or expired token', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/auth/password-reset/confirm',
        status: 400,
        body: { detail: 'Invalid or expired password reset token' },
      },
    ]);
    const { user } = renderReset();
    await user.type(screen.getByLabelText(/^Новый пароль/, { selector: 'input' }), 'new-password-1');
    await user.type(screen.getByLabelText(/^Повторите пароль/, { selector: 'input' }), 'new-password-1');
    await user.click(screen.getByRole('button', { name: 'Сохранить пароль' }));
    expect(await screen.findByText('Ссылка недействительна или устарела')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Запросить новую ссылку' })).toBeInTheDocument();
  });

  it('handles the rate limit', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/auth/password-reset/confirm',
        status: 429,
        headers: { 'Retry-After': '30' },
        body: { detail: 'Too many requests, please try again later' },
      },
    ]);
    const { user } = renderReset();
    await user.type(screen.getByLabelText(/^Новый пароль/, { selector: 'input' }), 'new-password-1');
    await user.type(screen.getByLabelText(/^Повторите пароль/, { selector: 'input' }), 'new-password-1');
    await user.click(screen.getByRole('button', { name: 'Сохранить пароль' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Повторите через 30 сек.');
  });
});
