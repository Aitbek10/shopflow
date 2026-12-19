import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { UserAdminUpdate, UserRead } from '../../../api/types';
import { mockFetch, type MockRequest } from '../../../test/fetchMock';
import { adminUser, customerUser, page } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminUsersPage from '../AdminUsersPage';

const blocked: UserRead = { ...customerUser, id: 3, email: 'fe-test-blocked@example.com', is_active: false };

function usersBackend(initial: UserRead[]) {
  const db = initial.map((u) => ({ ...u }));
  return {
    list: (req: MockRequest) => {
      const limit = Number(req.query.get('limit') ?? 20);
      const offset = Number(req.query.get('offset') ?? 0);
      return page(db.slice(offset, offset + limit), { total: db.length, limit, offset });
    },
    patch: (req: MockRequest) => {
      const id = Number(req.path.split('/')[2]);
      const user = db.find((u) => u.id === id);
      Object.assign(user ?? {}, req.body as UserAdminUpdate);
      return { ...user };
    },
  };
}

function setup(data: UserRead[] = [adminUser, customerUser, blocked], route = '/admin/users') {
  const backend = usersBackend(data);
  const api = mockFetch([
    { path: '/users', body: backend.list },
    { method: 'PATCH', path: /^\/users\/\d+$/, body: backend.patch },
  ]);
  const utils = renderWithProviders(<AdminUsersPage />, { route, path: '/admin/users', auth: 'admin' });
  return { api, ...utils };
}

const activeSwitch = (email: string) => screen.getByRole('switch', { name: `Учётная запись активна: ${email}` });
const adminSwitch = (email: string) => screen.getByRole('switch', { name: `Права администратора: ${email}` });

describe('AdminUsersPage', () => {
  it('disables both switches on the current admin\'s own row and explains why', async () => {
    setup();
    expect(await screen.findByText('Всего: 3 пользователя')).toBeInTheDocument();

    const ownRow = screen.getByRole('row', { name: /admin@example\.com/ });
    expect(within(ownRow).getByText('Вы')).toBeInTheDocument();
    for (const toggle of [activeSwitch(adminUser.email), adminSwitch(adminUser.email)]) {
      expect(toggle).toBeDisabled();
      expect(toggle).toBeChecked();
      expect(toggle).toHaveAccessibleDescription(/Свою учётную запись нельзя заблокировать/);
    }

    expect(activeSwitch(customerUser.email)).toBeEnabled();
    expect(adminSwitch(customerUser.email)).toBeEnabled();
    expect(activeSwitch(customerUser.email)).not.toHaveAccessibleDescription();
    expect(within(screen.getByRole('row', { name: /fe-test-blocked/ })).getByText('Заблокирован')).toBeInTheDocument();
  });

  it('asks for confirmation before blocking a user', async () => {
    const { user, api } = setup();
    await screen.findByText('Всего: 3 пользователя');

    await user.click(activeSwitch(customerUser.email));
    const dialog = screen.getByRole('alertdialog', { name: 'Заблокировать пользователя?' });
    expect(dialog).toHaveTextContent(`${customerUser.email} не сможет войти`);
    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
    expect(api.callsTo('PATCH', `/users/${customerUser.id}`)).toHaveLength(0);
    expect(activeSwitch(customerUser.email)).toBeChecked();

    await user.click(activeSwitch(customerUser.email));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Заблокировать' }));
    await waitFor(() => expect(api.callsTo('PATCH', `/users/${customerUser.id}`)).toHaveLength(1));
    expect(api.callsTo('PATCH', `/users/${customerUser.id}`)[0].body).toEqual({ is_active: false });
    expect(await screen.findByText(`${customerUser.email} заблокирован`)).toBeInTheDocument();
    await waitFor(() => expect(activeSwitch(customerUser.email)).not.toBeChecked());
  });

  it('unblocks without confirmation and confirms granting admin rights', async () => {
    const { user, api } = setup();
    await screen.findByText('Всего: 3 пользователя');

    await user.click(activeSwitch(blocked.email));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(api.callsTo('PATCH', '/users/3')[0]?.body).toEqual({ is_active: true }));
    expect(await screen.findByText(`${blocked.email} разблокирован`)).toBeInTheDocument();

    await user.click(adminSwitch(customerUser.email));
    const dialog = screen.getByRole('alertdialog', { name: 'Выдать права администратора?' });
    await user.click(within(dialog).getByRole('button', { name: 'Выдать права' }));
    await waitFor(() => expect(api.callsTo('PATCH', `/users/${customerUser.id}`)[0]?.body).toEqual({ is_admin: true }));
    await waitFor(() => expect(adminSwitch(customerUser.email)).toBeChecked());
  });

  it('paginates 20 users per page', async () => {
    const many = [
      adminUser,
      ...Array.from({ length: 24 }, (_, i) => ({ ...customerUser, id: 100 + i, email: `fe-test-${i}@example.com` })),
    ];
    const { user, api } = setup(many);
    expect(await screen.findByText('Всего: 25 пользователей')).toBeInTheDocument();
    expect(api.callsTo('GET', '/users')[0].query.get('limit')).toBe('20');

    await user.click(screen.getByRole('button', { name: 'Страница 2' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/users?page=2');
    expect(await screen.findByText('fe-test-23@example.com')).toBeInTheDocument();
    expect(api.callsTo('GET', '/users').at(-1)?.query.get('offset')).toBe('20');
  });
});
