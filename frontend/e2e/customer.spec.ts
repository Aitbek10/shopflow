import { accessToken, cancelPendingOrders, demoLogin, expect, test } from './support/test';

// Safety net: an order left behind by a failed test would keep its products reserved.
test.afterEach(async ({ context, request }) => {
  const token = accessToken(await context.storageState());
  if (token) await cancelPendingOrders(request, token);
});

test('guest cart -> demo login -> promo code -> demo order -> cancellation', async ({ page }) => {
  const product = 'Беспроводные наушники Wave TWS';
  const main = page.getByRole('main');
  const summary = main.getByRole('complementary', { name: 'Ваш заказ' });
  const failedCalls: string[] = [];
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400) failedCalls.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  const line = (label: string) => summary.getByRole('term').filter({ hasText: label }).locator('xpath=following-sibling::dd');

  await test.step('a guest fills the cart', async () => {
    await page.goto('/product/wave-tws');
    await main.getByRole('button', { name: 'Увеличить количество' }).click();
    await expect(main.getByRole('spinbutton', { name: 'Количество' })).toHaveValue('2');
    await main.getByRole('button', { name: 'В корзину', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Уведомления' })).toContainText('Товар добавлен в корзину');
    await main.getByRole('link', { name: 'Перейти в корзину' }).click();

    await expect(page).toHaveURL(/\/cart$/);
    await expect(main.getByRole('listitem', { name: product })).toBeVisible();
    // Promo codes need an account.
    await expect(summary.getByRole('region', { name: 'Промокод' })).toContainText('Промокоды работают после входа');
  });

  await test.step('the one-click login keeps the cart', async () => {
    await summary.getByRole('link', { name: 'войдите', exact: true }).click();
    await expect(page).toHaveURL(/\/login\?next=/);
    await demoLogin(page, 'Войти как покупатель');
    await expect(page).toHaveURL(/\/cart$/);
    await expect(main.getByRole('spinbutton', { name: `Количество: ${product}` })).toHaveValue('2');
  });

  await test.step('DEMO10 takes 10% off', async () => {
    const promo = summary.getByRole('region', { name: 'Промокод' });
    await promo.getByRole('textbox', { name: 'Код промокода' }).fill('demo10');
    await promo.getByRole('button', { name: 'Применить' }).click();
    await expect(line('Скидка по промокоду DEMO10')).toHaveText(/^−\d/);

    const subtotal = Number(await line('Товары, 2 товара').locator('data').getAttribute('value'));
    expect(subtotal).toBeGreaterThan(0);
    const total = Number(await line('Итого').locator('data').getAttribute('value'));
    expect(total).toBeCloseTo(subtotal * 0.9, 2);
  });

  await test.step('checkout says it is a demo and places the order', async () => {
    await summary.getByRole('link', { name: 'Оформить заказ' }).click();
    await expect(main.getByRole('heading', { level: 1, name: 'Оформление заказа' })).toBeVisible();
    await expect(main.getByText('Это демонстрационный заказ: он не будет доставлен, оплата не списывается.')).toBeVisible();
    await expect(line('Скидка по промокоду DEMO10')).toBeVisible();

    const submit = main.getByRole('button', { name: 'Оформить демо-заказ' });
    await submit.click();
    // The address is the only required field.
    const address = main.getByRole('textbox', { name: /^Адрес доставки/ });
    await expect(address).toBeFocused();
    await expect(address).toHaveAttribute('aria-invalid', 'true');
    await address.fill('г. Демоград, ул. Тестовая, д. 1');
    await submit.click();
  });

  await test.step('the order page shows the demo note and the discount', async () => {
    await expect(page).toHaveURL(/\/account\/orders\/\d+$/);
    const thanks = main.getByRole('region', { name: 'Спасибо за заказ!' });
    await expect(thanks).toContainText('Заказ оформлен в демо-режиме: он не будет доставлен, деньги не списываются.');
    await expect(main.getByRole('listitem').filter({ hasText: 'Ожидает оплаты — текущий этап' })).toBeVisible();
    const items = main.getByRole('table', { name: 'Товары в заказе' });
    await expect(items.getByRole('rowheader', { name: product })).toBeVisible();
    await expect(items.getByRole('rowheader', { name: 'Скидка по промокоду DEMO10' })).toBeVisible();
    // The cart became the order.
    await expect(page.getByRole('banner').getByRole('link', { name: 'Корзина пуста' })).toBeVisible();
  });

  await test.step('the shopper cancels the order', async () => {
    await main.getByRole('button', { name: 'Отменить заказ' }).click();
    const dialog = page.getByRole('alertdialog', { name: /^Отменить заказ № \d+\?$/ });
    await dialog.getByRole('button', { name: 'Отменить заказ' }).click();
    await expect(dialog).toBeHidden();
    await expect(main.getByText('Заказ отменён, товары вернулись в наличие.')).toBeVisible();
    await expect(main.getByRole('listitem').filter({ hasText: 'Отменён — заказ отменён' })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Отменить заказ' })).toHaveCount(0);
  });

  expect(failedCalls).toEqual([]);
});

test('a guest is asked to log in before the checkout', async ({ page }) => {
  await page.goto('/checkout');
  await expect(page).toHaveURL(/\/login\?next=%2Fcheckout$/);
  await expect(page.getByText('Войдите, чтобы оформить заказ')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти как покупатель' })).toBeVisible();
});
