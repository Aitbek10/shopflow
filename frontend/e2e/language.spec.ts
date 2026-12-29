import type { Page } from '@playwright/test';
import { expect, test } from './support/test';

const html = (page: Page) => page.locator('html');

/** Picks a language: in the header on desktop, in the menu on phones. */
async function switchLanguage(page: Page, isMobile: boolean, language: 'RU — русский' | 'EN — English') {
  if (isMobile) await page.getByRole('button', { name: /^(Открыть меню|Open menu)$/ }).click();
  const scope = isMobile ? page.getByRole('dialog', { name: /^(Меню|Menu)$/ }) : page.getByRole('banner');
  const button = scope.getByRole('button', { name: language });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  if (isMobile) await page.keyboard.press('Escape');
}

test('the RU / EN switch changes the interface and is remembered', async ({ page, isMobile }) => {
  await page.goto('/catalog');
  await expect(html(page)).toHaveAttribute('lang', 'ru');
  await expect(page.getByRole('heading', { level: 1, name: 'Каталог' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Умная лампа Lumi E27', exact: true })).toBeVisible();

  await switchLanguage(page, isMobile, 'EN — English');
  await expect(html(page)).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1, name: 'Catalog' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Demo project' })).toContainText('Products are fictional');
  // The catalog itself is translated as well.
  await expect(page.getByRole('link', { name: 'Lumi E27 Smart Bulb', exact: true })).toBeVisible();

  await page.reload();
  await expect(html(page)).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1, name: 'Catalog' })).toBeVisible();

  await switchLanguage(page, isMobile, 'RU — русский');
  await expect(html(page)).toHaveAttribute('lang', 'ru');
  await expect(page.getByRole('heading', { level: 1, name: 'Каталог' })).toBeVisible();
});

test.describe('a browser in another language', () => {
  test.use({ locale: 'en-US' });

  test('starts in English', async ({ page }) => {
    await page.goto('/catalog');
    await expect(html(page)).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1, name: 'Catalog' })).toBeVisible();
  });
});
