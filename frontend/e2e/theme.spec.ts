import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScroll, test } from './support/test';

const html = (page: Page) => page.locator('html');
const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT = 'rgb(248, 250, 252)';
const DARK = 'rgb(11, 18, 32)';

/** The switch: in the header on desktop, in the menu on phones. */
async function themeSwitch(page: Page, isMobile: boolean) {
  if (!isMobile) return page.getByRole('banner').getByRole('switch', { name: 'Тёмная тема' });
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  return page.getByRole('dialog', { name: 'Меню' }).getByRole('switch', { name: 'Тёмная тема' });
}

test('the theme switch changes the colours and is remembered', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await background(page)).toBe(LIGHT);

  const toggle = await themeSwitch(page, isMobile);
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  expect(await background(page)).toBe(DARK);
  // The circle has spread and left nothing behind.
  await expect(html(page)).not.toHaveAttribute('data-theme-change');
  await expectNoSidewaysScroll(page);

  // Another page and a new visit stay dark.
  await page.goto('/catalog');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  const again = await themeSwitch(page, isMobile);
  await expect(again).toBeChecked();
  await again.click();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await background(page)).toBe(LIGHT);
  expect(errors).toEqual([]);
});

test('without a choice the theme is that of the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/catalog');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
});

test('the saved theme is there before the storefront starts', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shopflow.theme', 'dark'));
  // Without the application itself only the early script has run.
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  expect(await background(page)).toBe(DARK);
});
