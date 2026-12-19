import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { customerUser } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import LoginPage from './LoginPage';

const targets = (
  <>
    <Route path="/" element={<h1>Главная страница</h1>} />
    <Route path="/checkout" element={<h1>Страница оформления</h1>} />
    <Route path="/account" element={<h1>Страница профиля</h1>} />
  </>
);

function renderLogin(route = '/login', login = vi.fn(async () => customerUser)) {
  const utils = renderWithProviders(<LoginPage />, {
    route,
    path: '/login',
    auth: { login },
    extraRoutes: targets,
  });
  return { ...utils, login };
}

const emailInput = () => screen.getByRole('textbox', { name: 'Email' });
const passwordInput = () => screen.getByLabelText(/^Пароль/, { selector: 'input' });
const location = () => screen.getByTestId('location').textContent;

async function fillAndSubmit(user: ReturnType<typeof renderLogin>['user'], email = 'fe-test-login@example.com') {
  await user.type(emailInput(), email);
  await user.type(passwordInput(), 'demo-password-1');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
}

describe('LoginPage', () => {
  it('validates the fields on the client before calling the API', async () => {
    const { user, login } = renderLogin();
    expect(document.title).toBe('Вход — ShopFlow');

    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(screen.getByText('Введите email.')).toBeInTheDocument();
    expect(screen.getByText('Введите пароль.')).toBeInTheDocument();
    expect(emailInput()).toHaveFocus();

    await user.type(emailInput(), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(screen.getByText(/Введите корректный email/)).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('shows the translated 401 error, clears the password and stays on the page', async () => {
    const login = vi.fn(async () => {
      throw new ApiError({ status: 401, detail: 'Incorrect email or password', path: '/auth/login' });
    });
    const { user } = renderLogin('/login?next=%2Fcheckout', login);
    await fillAndSubmit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный email или пароль.');
    expect(login).toHaveBeenCalledWith('fe-test-login@example.com', 'demo-password-1');
    expect(passwordInput()).toHaveValue('');
    expect(passwordInput()).toHaveFocus();
    expect(location()).toBe('/login?next=%2Fcheckout');
  });

  it('shows the inactive-account message for 403', async () => {
    const login = vi.fn(async () => {
      throw new ApiError({ status: 403, detail: 'Inactive user', path: '/auth/login' });
    });
    const { user } = renderLogin('/login', login);
    await fillAndSubmit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Учётная запись заблокирована');
  });

  it('locks the form for the Retry-After seconds after 429', async () => {
    const login = vi.fn(async () => {
      throw new ApiError({
        status: 429,
        detail: 'Too many failed attempts, please try again later',
        retryAfter: 30,
        path: '/auth/login',
      });
    });
    const { user } = renderLogin('/login', login);
    await fillAndSubmit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Слишком много неудачных попыток входа. Попробуйте позже. Повторите через 30 сек.',
    );
    const locked = screen.getByRole('button', { name: /Повторите через \d+ сек\./ });
    expect(locked).toBeDisabled();
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('redirects to a safe relative ?next after login', async () => {
    const { user, login } = renderLogin('/login?next=%2Fcheckout');
    expect(screen.getByText(/Войдите, чтобы оформить заказ/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Зарегистрироваться' })).toHaveAttribute(
      'href',
      '/register?next=%2Fcheckout',
    );

    await fillAndSubmit(user);
    expect(await screen.findByRole('heading', { name: 'Страница оформления' })).toBeInTheDocument();
    expect(location()).toBe('/checkout');
    expect(login).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['protocol-relative URL', '//evil.example.com/steal'],
    ['absolute URL', 'https://evil.example.com/'],
    ['backslash trick', '/\\evil.example.com'],
    ['relative path without a slash', 'evil.example.com'],
    ['javascript: URL', 'javascript:alert(1)'],
  ])('ignores an unsafe ?next (%s) and goes home', async (_label, next) => {
    const { user } = renderLogin(`/login?next=${encodeURIComponent(next)}`);
    // Unsafe values are not passed on to the register link either.
    expect(screen.getByRole('link', { name: 'Зарегистрироваться' })).toHaveAttribute('href', '/register');

    await fillAndSubmit(user);
    expect(await screen.findByRole('heading', { name: 'Главная страница' })).toBeInTheDocument();
    expect(location()).toBe('/');
  });

  it('sends an already logged-in user straight to ?next', async () => {
    renderWithProviders(<LoginPage />, {
      route: '/login?next=%2Faccount',
      path: '/login',
      auth: 'customer',
      extraRoutes: targets,
    });
    expect(await screen.findByRole('heading', { name: 'Страница профиля' })).toBeInTheDocument();
    expect(location()).toBe('/account');
  });
});
