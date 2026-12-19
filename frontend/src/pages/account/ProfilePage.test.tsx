import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../test/fetchMock';
import { adminUser, customerUser } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import ProfilePage from './ProfilePage';

const NEW_TOKEN = 'header.eyJzdWIiOiIyIiwiZXhwIjo0MTAyNDQ0ODAxfQ.new-signature';

function renderProfile(auth: 'customer' | 'admin' = 'customer') {
  return renderWithProviders(<ProfilePage />, { route: '/account', path: '/account', auth });
}

const passwordSection = () => screen.getByRole('region', { name: 'Смена пароля' });
const currentInput = () => within(passwordSection()).getByLabelText(/^Текущий пароль/, { selector: 'input' });
const newInput = () => within(passwordSection()).getByLabelText(/^Новый пароль/, { selector: 'input' });
const confirmInput = () =>
  within(passwordSection()).getByLabelText(/^Повторите новый пароль/, { selector: 'input' });
const changeButton = () => within(passwordSection()).getByRole('button', { name: 'Изменить пароль' });

describe('ProfilePage', () => {
  it('shows the email, role and registration date', () => {
    mockFetch([]);
    renderProfile();
    expect(screen.getByRole('heading', { level: 1, name: 'Мой профиль' })).toBeInTheDocument();
    expect(document.title).toBe('Мой профиль — ShopFlow');
    const account = screen.getByRole('region', { name: 'Аккаунт' });
    expect(within(account).getByText(customerUser.email)).toBeInTheDocument();
    expect(within(account).getByText('Покупатель')).toBeInTheDocument();
    const registered = account.querySelector('time');
    expect(registered).toHaveAttribute('datetime', customerUser.created_at);
    expect(registered?.textContent).toMatch(/^\d{1,2} декабря 2026/);
    expect(screen.queryByRole('link', { name: 'Открыть админ-панель' })).not.toBeInTheDocument();
  });

  it('shows the admin role and a link to the admin panel for admins', () => {
    mockFetch([]);
    renderProfile('admin');
    expect(screen.getByText('Администратор')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Открыть админ-панель' })).toHaveAttribute('href', '/admin');
    expect(screen.getByText(adminUser.email)).toBeInTheDocument();
  });

  it('saves a new name and updates the auth user', async () => {
    const api = mockFetch([
      { method: 'PATCH', path: '/users/me', body: { ...customerUser, full_name: 'Новое Имя' } },
    ]);
    const { user, auth } = renderProfile();
    const section = screen.getByRole('region', { name: 'Личные данные' });
    const nameInput = within(section).getByRole('textbox', { name: /^Имя/ });
    const save = within(section).getByRole('button', { name: 'Сохранить' });
    expect(save).toBeDisabled(); // nothing changed yet

    await user.clear(nameInput);
    await user.type(nameInput, '  Новое Имя ');
    await user.click(save);

    await waitFor(() => expect(auth.setUser).toHaveBeenCalledWith({ ...customerUser, full_name: 'Новое Имя' }));
    expect(api.callsTo('PATCH', '/users/me')[0].body).toEqual({ full_name: 'Новое Имя' });
    expect(await screen.findByText('Имя сохранено')).toBeInTheDocument();
    expect(auth.updateToken).not.toHaveBeenCalled();
  });

  it('changes the password and stores the NEW token returned by the API', async () => {
    const api = mockFetch([
      {
        method: 'PATCH',
        path: '/users/me',
        body: { ...customerUser, access_token: NEW_TOKEN, token_type: 'bearer' },
        delay: 20,
      },
    ]);
    const { user, auth } = renderProfile();

    await user.type(currentInput(), 'old-password-1');
    await user.type(newInput(), 'new-password-2');
    await user.type(confirmInput(), 'new-password-2');
    const button = changeButton();
    await user.click(button);
    await user.click(button); // no double submit while the request is running

    await waitFor(() => expect(auth.updateToken).toHaveBeenCalledWith(NEW_TOKEN));
    const patches = api.callsTo('PATCH', '/users/me');
    expect(patches).toHaveLength(1);
    expect(patches[0].body).toEqual({ password: 'new-password-2', current_password: 'old-password-1' });
    // The cached user never contains the token fields.
    expect(auth.setUser).toHaveBeenCalledWith(customerUser);
    expect(await screen.findByText('Пароль изменён. Другие сеансы завершены.')).toBeInTheDocument();
    expect(currentInput()).toHaveValue('');
    expect(newInput()).toHaveValue('');
    expect(confirmInput()).toHaveValue('');
  });

  it('shows a wrong current password on its field and keeps the old token', async () => {
    mockFetch([
      {
        method: 'PATCH',
        path: '/users/me',
        status: 400,
        body: { detail: 'Current password is missing or incorrect' },
      },
    ]);
    const { user, auth } = renderProfile();
    await user.type(currentInput(), 'wrong-password');
    await user.type(newInput(), 'new-password-2');
    await user.type(confirmInput(), 'new-password-2');
    await user.click(changeButton());

    expect(await screen.findByText('Текущий пароль не указан или указан неверно.')).toBeInTheDocument();
    expect(currentInput()).toHaveAttribute('aria-invalid', 'true');
    expect(currentInput()).toHaveFocus();
    expect(auth.updateToken).not.toHaveBeenCalled();
  });

  it('validates the new password on the client', async () => {
    const api = mockFetch([]);
    const { user } = renderProfile();
    await user.click(changeButton());
    expect(screen.getByText('Введите текущий пароль.')).toBeInTheDocument();

    await user.type(currentInput(), 'same-password-1');
    await user.type(newInput(), 'same-password-1');
    await user.type(confirmInput(), 'other-password');
    await user.click(changeButton());
    expect(screen.getByText('Новый пароль должен отличаться от текущего.')).toBeInTheDocument();
    expect(screen.getByText('Пароли не совпадают.')).toBeInTheDocument();
    expect(api.callsTo('PATCH', '/users/me')).toHaveLength(0);
  });

  it('logs out', async () => {
    mockFetch([]);
    const { user, auth } = renderProfile();
    await user.click(screen.getByRole('button', { name: 'Выйти' }));
    expect(auth.logout).toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });
});
