import { expect, test } from './support/test';

test.skip(({ isMobile }) => !isMobile, 'the menu button exists on small screens only');

test('the menu opens, traps the focus and closes with Escape', async ({ page }) => {
  await page.goto('/catalog');
  const openButton = page.getByRole('button', { name: 'Открыть меню' });
  const menu = page.getByRole('dialog', { name: 'Меню' });
  await expect(openButton).toHaveAttribute('aria-expanded', 'false');

  await openButton.click();
  await expect(menu).toBeVisible();
  await expect(menu.getByText('Демо-проект (портфолио).')).toBeVisible();
  await expect.poll(() => menu.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Shift+Tab');
  expect(await menu.evaluate((node) => node.contains(document.activeElement))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(openButton).toBeFocused();
});

test('the menu leads to a category and to the cart', async ({ page }) => {
  await page.goto('/catalog');
  const openButton = page.getByRole('button', { name: 'Открыть меню' });
  const menu = page.getByRole('dialog', { name: 'Меню' });

  await openButton.click();
  await menu.getByRole('navigation', { name: 'Каталог' }).getByRole('link', { name: 'Умный дом' }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/\/catalog\?category=smart-home$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Умный дом' })).toBeVisible();

  await openButton.click();
  await menu.getByRole('navigation', { name: 'Аккаунт' }).getByRole('link', { name: 'Корзина' }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Корзина' })).toBeVisible();
});
