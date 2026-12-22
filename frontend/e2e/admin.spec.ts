import { accessToken, bearer, expect, expectNoSidewaysScroll, test } from './support/test';
import type { OrderRead, Page, ReviewAdminRead } from '../src/api/types';

// Every test opens the admin panel as the shared read-only demo admin.
test.use({
  storageState: async ({ demoAdmin }, use) => use(demoAdmin),
});

test('the demo admin sees the overview and the sales statistics', async ({ page }) => {
  await page.goto('/admin');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Обзор' })).toBeVisible();
  await expect(main.getByText(/^Демо-режим: админка только для просмотра\./)).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Выручка за 30 дней' })).toBeVisible();

  await main.getByRole('navigation', { name: 'Разделы админ-панели' }).getByRole('link', { name: 'Статистика' }).click();
  await expect(main.getByRole('heading', { level: 1, name: 'Статистика продаж' })).toBeVisible();
  for (const figure of ['Выручка', 'Заказов', 'Средний чек', 'Отменено']) {
    await expect(main.getByRole('term').filter({ hasText: new RegExp(`^${figure}$`) })).toBeVisible();
  }

  const period = main.getByRole('radiogroup', { name: 'Период' });
  await expect(period.getByRole('radio', { name: '30 дней' })).toBeChecked();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/v1/stats/') && r.url().includes('days=90') && r.ok()),
    period.getByRole('radio', { name: '90 дней' }).click(),
  ]);
  await expect(page).toHaveURL(/\/admin\/stats\?days=90$/);
  await expect(period.getByRole('radio', { name: '90 дней' })).toBeChecked();
});

test("customers' accounts are masked and their switches are off", async ({ page }) => {
  await page.goto('/admin/users');
  const rows = page.getByRole('table', { name: 'Пользователи' }).getByRole('row').filter({ has: page.getByRole('switch') });
  await expect(rows.first()).toBeVisible();

  // "a***@e***.com", or the generated address of a demo account.
  const emails = await rows.evaluateAll((list) => list.map((row) => row.querySelectorAll('td')[1]?.textContent ?? ''));
  for (const email of emails) {
    expect(email).toMatch(/^(.\*{3}@.\*{3}|demo-(admin|shopper-[0-9a-f]{12})@example\.com)/);
  }
  const masked = rows.filter({ hasText: '***@' });
  await expect(masked.first()).toContainText('Скрыто в демо-режиме');

  const switches = page.getByRole('main').getByRole('switch');
  for (const control of await switches.all()) await expect(control).toBeDisabled();
});

test.describe('order contacts', () => {
  // Here, not in the test: this is decided before the fixture logs in and places the order.
  test.skip(({ isMobile }) => isMobile, 'the API masks the data: once is enough (demo logins are limited)');

  test("customers' contacts in orders are hidden", async ({ page, demoOrder }) => {
    await page.goto(`/admin/orders?user=${demoOrder.userId}&open=${demoOrder.id}`);
    const table = page.getByRole('table', { name: 'Заказы' });
    await expect(table.getByRole('rowheader', { name: `№ ${demoOrder.id}` })).toBeVisible();
    for (const field of ['Адрес (демо)', 'Телефон', 'Комментарий']) {
      const value = table.getByRole('term').filter({ hasText: field }).locator('xpath=following-sibling::dd');
      await expect(value).toHaveText('Скрыто в демо-режиме');
    }
    for (const secret of [demoOrder.address, demoOrder.phone, demoOrder.comment]) {
      await expect(page.getByText(secret)).toHaveCount(0);
    }
  });
});

/** One row for each list that is empty in a new database (as in CI); the values are long on purpose. */
const listedOrder: OrderRead = {
  id: 1001,
  user_id: 1,
  status: 'delivered',
  subtotal: '124990.00',
  discount_amount: '12499.00',
  promo_code: 'DEMO10',
  total_amount: '112491.00',
  shipping_address: 'г. Демоград, ул. Примерная, д. 1',
  contact_phone: null,
  comment: null,
  items: [
    {
      product_id: 1,
      product_name: 'Беспроводные наушники Wave TWS',
      unit_price: '124990.00',
      quantity: 1,
      subtotal: '124990.00',
    },
  ],
  created_at: '2026-01-15T10:00:00Z',
  updated_at: '2026-01-15T10:00:00Z',
};
const listedReview: ReviewAdminRead = {
  id: 1001,
  product_id: 1,
  product_name: 'Беспроводные наушники Wave TWS',
  product_slug: 'wave-tws',
  user_id: 1,
  author_email: 'i***@e***.com',
  author_name: 'Скрыто в демо-режиме',
  rating: 5,
  text: 'Пользуюсь каждый день, всё устраивает. '.repeat(6).trim(),
  verified_purchase: true,
  created_at: '2026-01-15T10:00:00Z',
  updated_at: '2026-01-15T10:00:00Z',
};

test('wide tables scroll inside their own block, never the whole page', async ({ page }) => {
  // Only the layout is checked here, so the rows do not depend on what the database holds.
  const listOf = <T>(row: T): Page<T> => ({ items: [row], total: 1, limit: 20, offset: 0 });
  await page.route(/\/api\/v1\/orders\/all(\?|$)/, (route) => route.fulfill({ json: listOf(listedOrder) }));
  await page.route(/\/api\/v1\/reviews(\?|$)/, (route) => route.fulfill({ json: listOf(listedReview) }));

  for (const [path, table] of [
    ['/admin/products', 'Товары'],
    ['/admin/orders', 'Заказы'],
    ['/admin/promo-codes', 'Промокоды'],
    ['/admin/reviews', 'Отзывы'],
  ]) {
    await page.goto(path);
    // More than the header: the rows are loaded.
    await expect(page.getByRole('table', { name: table }).getByRole('row').nth(1)).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
});

test('nothing can be saved: the form is inert and the API refuses', async ({ page, demoAdmin, request }) => {
  await page.goto('/admin/products');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Изменить «Умная лампа Lumi E27»' }).click();
  const form = main.getByRole('form', { name: 'Редактирование товара' });
  await expect(form.getByText('сохранение отключено: демо-админка только для просмотра')).toBeVisible();
  await expect(form.getByRole('button', { name: 'Сохранить изменения' })).toBeDisabled();
  await expect(main.getByRole('button', { name: 'Удалить', exact: true })).toBeDisabled();

  // Pressing Enter in a field does not submit the form either.
  const writes: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') writes.push(`${r.method()} ${r.url()}`);
  });
  const url = page.url();
  const name = form.getByRole('textbox', { name: 'Название', exact: true });
  await name.fill('Изменённое название');
  await name.press('Enter');
  await page.reload();
  await expect(name).toHaveValue('Умная лампа Lumi E27');
  expect(page.url()).toBe(url);
  expect(writes).toEqual([]);

  // The server does not rely on the interface. The body repeats the current name, so even an
  // accepted request would change nothing.
  const token = accessToken(demoAdmin);
  expect(token).not.toBeNull();
  const id = new URL(url).pathname.split('/').at(-1) ?? '';
  const response = await request.patch(`/api/v1/products/${id}`, {
    headers: bearer(token ?? ''),
    data: { name: 'Умная лампа Lumi E27' },
  });
  expect(response.status()).toBe(403);
  expect(await response.json()).toEqual({ detail: 'Demo admin is read-only' });
});
