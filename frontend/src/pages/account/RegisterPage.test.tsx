import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { customerUser } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import RegisterPage from './RegisterPage';

function renderRegister(route = '/register', register = vi.fn(async () => customerUser)) {
  const utils = renderWithProviders(<RegisterPage />, {
    route,
    path: '/register',
    auth: { register },
    extraRoutes: (
      <>
        <Route path="/" element={<h1>Главная страница</h1>} />
        <Route path="/checkout" element={<h1>Страница оформления</h1>} />
      </>
    ),
  });
  return { ...utils, register };
}

const emailInput = () => screen.getByRole('textbox', { name: 'Email' });
const nameInput = () => screen.getByRole('textbox', { name: /^Имя/ });
const passwordInput = () => screen.getByLabelText(/^Пароль/, { selector: 'input' });
const confirmInput = () => screen.getByLabelText(/^Повторите пароль/, { selector: 'input' });
const submit = () => screen.getByRole('button', { name: 'Зарегистрироваться' });

describe('RegisterPage', () => {
  it('mirrors the backend limits on the client', async () => {
    const { user, register } = renderRegister();
    expect(document.title).toBe('Регистрация — ShopFlow');

    await user.click(submit());
    expect(screen.getByText('Введите email.')).toBeInTheDocument();
    expect(screen.getByText('Введите пароль.')).toBeInTheDocument();
    expect(screen.getByText('Повторите пароль.')).toBeInTheDocument();

    await user.type(emailInput(), 'fe-test-register@example.com');
    await user.type(passwordInput(), 'short');
    await user.click(submit());
    expect(screen.getByText('Не менее 8 символов.')).toBeInTheDocument();

    // 37 Cyrillic letters = 74 bytes in UTF-8: over the 72-byte bcrypt limit.
    await user.clear(passwordInput());
    await user.type(passwordInput(), 'я'.repeat(37));
    await user.type(confirmInput(), 'другой-пароль');
    await user.click(submit());
    expect(screen.getByText(/не более 72 байт/)).toBeInTheDocument();
    expect(screen.getByText('Пароли не совпадают.')).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it('registers, trims the email, sends null for an empty name and follows a safe ?next', async () => {
    const { user, register } = renderRegister('/register?next=%2Fcheckout');
    expect(screen.getByText(/После регистрации товары из корзины сохранятся/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Войти' })).toHaveAttribute('href', '/login?next=%2Fcheckout');

    await user.type(emailInput(), '  fe-test-register@example.com ');
    await user.type(passwordInput(), 'demo-password-1');
    await user.type(confirmInput(), 'demo-password-1');
    await user.click(submit());

    expect(await screen.findByRole('heading', { name: 'Страница оформления' })).toBeInTheDocument();
    expect(register).toHaveBeenCalledWith({
      email: 'fe-test-register@example.com',
      password: 'demo-password-1',
      full_name: null,
    });
    expect(await screen.findByText('Аккаунт создан, вы вошли в демо-магазин')).toBeInTheDocument();
  });

  it('shows the 409 "email taken" error on the email field with a login link', async () => {
    const register = vi.fn(async () => {
      throw new ApiError({ status: 409, detail: 'Email already registered', method: 'POST', path: '/auth/register' });
    });
    const { user } = renderRegister('/register?next=%2F%2Fevil.example.com', register);

    await user.type(emailInput(), 'fe-test-taken@example.com');
    await user.type(nameInput(), 'Тест');
    await user.type(passwordInput(), 'demo-password-1');
    await user.type(confirmInput(), 'demo-password-1');
    await user.click(submit());

    expect(await screen.findByText('Пользователь с таким email уже зарегистрирован.')).toBeInTheDocument();
    expect(emailInput()).toHaveAttribute('aria-invalid', 'true');
    expect(emailInput()).toHaveFocus();
    // The unsafe ?next is dropped from the login link.
    expect(screen.getByRole('link', { name: 'Войдите в аккаунт' })).toHaveAttribute('href', '/login');
    expect(screen.getByTestId('location')).toHaveTextContent('/register');
  });

  it('offers a manual login when the account was created but the automatic login failed', async () => {
    const register = vi.fn(async () => {
      throw new ApiError({
        status: 429,
        detail: 'Too many requests, please try again later',
        retryAfter: 5,
        method: 'POST',
        path: '/auth/login',
      });
    });
    const { user } = renderRegister('/register', register);
    await user.type(emailInput(), 'fe-test-auto@example.com');
    await user.type(passwordInput(), 'demo-password-1');
    await user.type(confirmInput(), 'demo-password-1');
    await user.click(submit());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Аккаунт создан, но войти автоматически не удалось');
    expect(alert).toHaveTextContent('Повторите через 5 сек.');
  });
});
