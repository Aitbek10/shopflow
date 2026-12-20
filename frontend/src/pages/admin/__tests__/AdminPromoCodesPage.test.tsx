import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PromoCodeRead } from '../../../api/types';
import { mockFetch } from '../../../test/fetchMock';
import { page } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminPromoCodesPage from '../AdminPromoCodesPage';
import { makePromo } from './adminFixtures';

const promos: PromoCodeRead[] = [
  makePromo({ id: 1, code: 'DEMO10' }),
  makePromo({
    id: 2,
    code: 'WELCOME500',
    description: null,
    discount_type: 'fixed',
    value: '500.00',
    min_order_total: '3000.00',
    max_uses: 5,
    used_count: 5,
  }),
  makePromo({
    id: 3,
    code: 'SUMMER2025',
    value: '15.00',
    valid_from: '2025-06-01T00:00:00Z',
    valid_until: '2025-09-01T00:00:00Z',
    used_count: 2,
  }),
  makePromo({ id: 4, code: 'OFF', is_active: false }),
];

function render() {
  return renderWithProviders(<AdminPromoCodesPage />, {
    route: '/admin/promo-codes',
    path: '/admin/promo-codes',
    auth: 'admin',
  });
}

const rowOf = (code: string) => screen.getByRole('rowheader', { name: new RegExp(`^${code}`) }).closest('tr')!;

describe('AdminPromoCodesPage', () => {
  it('lists the codes with discount, usage and status', async () => {
    mockFetch([{ path: '/promo-codes', body: page(promos) }]);
    render();
    expect(screen.getByRole('heading', { level: 1, name: 'Промокоды' })).toBeInTheDocument();
    expect(document.title).toBe('Промокоды — админ-панель — ShopFlow');
    expect(await screen.findByText('Всего: 4 промокода')).toBeInTheDocument();

    const demo = within(rowOf('DEMO10'));
    expect(demo.getByText('10 %')).toBeInTheDocument();
    expect(demo.getByText('0 / ∞')).toBeInTheDocument();
    expect(demo.getByText('Активен')).toBeInTheDocument();
    expect(demo.getByText('Бессрочно')).toBeInTheDocument();

    const welcome = within(rowOf('WELCOME500'));
    expect(welcome.getByText(/^500\s₽$/)).toBeInTheDocument();
    expect(welcome.getByText(/^3\s000\s₽$/)).toBeInTheDocument();
    expect(welcome.getByLabelText('5 из 5')).toHaveTextContent('5 / 5');
    expect(welcome.getByText('Исчерпан')).toBeInTheDocument();

    expect(within(rowOf('SUMMER2025')).getByText('Истёк')).toBeInTheDocument();
    expect(within(rowOf('OFF')).getByText('Выключен')).toBeInTheDocument();
    expect(within(rowOf('OFF')).getByRole('button', { name: 'Включить промокод OFF' })).toBeInTheDocument();
  });

  it('creates a code: validates on the client, then POSTs the normalised payload', async () => {
    const api = mockFetch([
      { path: '/promo-codes', body: page([]) },
      {
        method: 'POST',
        path: '/promo-codes',
        status: 201,
        body: (req) => makePromo({ id: 9, ...(req.body as object) }),
      },
    ]);
    const { user } = render();
    expect(await screen.findByRole('heading', { name: 'Промокодов пока нет' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Новый промокод' })[0]);

    const dialog = await screen.findByRole('dialog', { name: 'Новый промокод' });
    const ui = within(dialog);
    await user.click(ui.getByRole('button', { name: 'Создать промокод' }));
    expect(ui.getByText('Введите код.')).toBeInTheDocument();
    expect(ui.getByText('Укажите размер скидки.')).toBeInTheDocument();
    expect(ui.getByRole('textbox', { name: /^Код/ })).toHaveFocus();

    await user.type(ui.getByRole('textbox', { name: /^Код/ }), 'sale-15');
    expect(ui.getByRole('textbox', { name: /^Код/ })).toHaveValue('SALE-15');
    await user.type(ui.getByRole('textbox', { name: /^Скидка, %/ }), '95');
    await user.click(ui.getByRole('button', { name: 'Создать промокод' }));
    expect(ui.getByText('Скидка в процентах должна быть от 1 до 90.')).toBeInTheDocument();

    await user.clear(ui.getByRole('textbox', { name: /^Скидка, %/ }));
    await user.type(ui.getByRole('textbox', { name: /^Скидка, %/ }), '15');
    await user.clear(ui.getByRole('textbox', { name: /^Минимальная сумма/ }));
    await user.type(ui.getByRole('textbox', { name: /^Минимальная сумма/ }), '2000');
    await user.type(ui.getByRole('spinbutton', { name: /^Лимит использований/ }), '50');
    expect(ui.getByText(/Скидка 15 % на заказ от 2\s000\s₽/)).toBeInTheDocument();
    await user.click(ui.getByRole('button', { name: 'Создать промокод' }));

    await waitFor(() => expect(api.callsTo('POST', '/promo-codes')).toHaveLength(1));
    expect(api.callsTo('POST', '/promo-codes')[0].body).toEqual({
      code: 'SALE-15',
      description: null,
      discount_type: 'percent',
      value: '15.00',
      min_order_total: '2000.00',
      max_uses: 50,
      valid_from: null,
      valid_until: null,
      is_active: true,
    });
    expect(await screen.findByText('Промокод SALE-15 создан')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('maps a 409 duplicate code onto the code field', async () => {
    mockFetch([
      { path: '/promo-codes', body: page(promos) },
      { method: 'POST', path: '/promo-codes', status: 409, body: { detail: 'Promo code already exists' } },
    ]);
    const { user } = render();
    await screen.findByText('Всего: 4 промокода');
    await user.click(screen.getByRole('button', { name: 'Новый промокод' }));
    const ui = within(await screen.findByRole('dialog', { name: 'Новый промокод' }));
    await user.type(ui.getByRole('textbox', { name: /^Код/ }), 'demo10');
    await user.type(ui.getByRole('textbox', { name: /^Скидка, %/ }), '10');
    await user.click(ui.getByRole('button', { name: 'Создать промокод' }));
    expect(await ui.findByText('Промокод с таким кодом уже существует.')).toBeInTheDocument();
    expect(ui.getByRole('textbox', { name: /^Код/ })).toHaveFocus();
  });

  it('edits a code with a PATCH of the changed fields only (the code is read-only)', async () => {
    const api = mockFetch([
      { path: '/promo-codes', body: page(promos) },
      { method: 'PATCH', path: '/promo-codes/1', body: (req) => ({ ...promos[0], ...(req.body as object) }) },
    ]);
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Изменить промокод DEMO10' }));
    const ui = within(await screen.findByRole('dialog', { name: 'Промокод DEMO10' }));
    expect(ui.getByRole('textbox', { name: /^Код/ })).toHaveAttribute('readonly');

    await user.click(ui.getByRole('button', { name: 'Сохранить' }));
    expect(await screen.findByText('Изменений нет — сохранять нечего.')).toBeInTheDocument();
    expect(api.callsTo('PATCH', '/promo-codes/1')).toHaveLength(0);

    await user.click(ui.getByRole('radio', { name: 'Сумма' }));
    await user.clear(ui.getByRole('textbox', { name: /^Скидка, ₽/ }));
    await user.type(ui.getByRole('textbox', { name: /^Скидка, ₽/ }), '300');
    await user.click(ui.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => expect(api.callsTo('PATCH', '/promo-codes/1')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/promo-codes/1')[0].body).toEqual({ discount_type: 'fixed', value: '300.00' });
    expect(await screen.findByText('Промокод DEMO10 сохранён')).toBeInTheDocument();
  });

  it('switches a code off and on', async () => {
    const api = mockFetch([
      { path: '/promo-codes', body: page(promos) },
      { method: 'PATCH', path: '/promo-codes/1', body: { ...promos[0], is_active: false } },
    ]);
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Выключить промокод DEMO10' }));
    await waitFor(() => expect(api.callsTo('PATCH', '/promo-codes/1')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/promo-codes/1')[0].body).toEqual({ is_active: false });
    expect(await screen.findByText('Промокод DEMO10 выключен')).toBeInTheDocument();
  });

  it('deletes an unused code after a confirmation', async () => {
    const api = mockFetch([
      { path: '/promo-codes', body: page(promos) },
      { method: 'DELETE', path: '/promo-codes/1', status: 204 },
    ]);
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Удалить промокод DEMO10' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Удалить промокод DEMO10?' });
    await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(api.callsTo('DELETE', '/promo-codes/1')).toHaveLength(1));
    expect(await screen.findByText('Промокод DEMO10 удалён')).toBeInTheDocument();
  });

  it('offers to deactivate a used code instead of deleting it', async () => {
    const api = mockFetch([
      { path: '/promo-codes', body: page(promos) },
      { method: 'PATCH', path: '/promo-codes/3', body: { ...promos[2], is_active: false } },
    ]);
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Удалить промокод SUMMER2025' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Промокод SUMMER2025 нельзя удалить' });
    expect(dialog).toHaveTextContent('использован в 2 заказах');
    await user.click(within(dialog).getByRole('button', { name: 'Выключить промокод' }));

    await waitFor(() => expect(api.callsTo('PATCH', '/promo-codes/3')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/promo-codes/3')[0].body).toEqual({ is_active: false });
    expect(api.callsTo('DELETE', /^\/promo-codes\//)).toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('explains a 409 when the code was used meanwhile', async () => {
    mockFetch([
      { path: '/promo-codes', body: page(promos) },
      {
        method: 'DELETE',
        path: '/promo-codes/1',
        status: 409,
        body: { detail: 'Promo code has already been used: deactivate it instead of deleting' },
      },
    ]);
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Удалить промокод DEMO10' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
    expect(await screen.findByText('Промокод DEMO10 уже использован')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Выключить' })).toBeInTheDocument();
  });

  it('shows an error state when the list fails', async () => {
    mockFetch([{ path: '/promo-codes', status: 500, body: { detail: 'Internal Server Error' } }]);
    render();
    expect(await screen.findByRole('heading', { name: 'Не удалось загрузить промокоды' })).toBeInTheDocument();
  });
});
