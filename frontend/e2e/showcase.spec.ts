import { expect, expectNoSidewaysScroll, test } from './support/test';
import type { Page } from '@playwright/test';

/**
 * The 3D scenes and what replaces them. Without WebGL the pictures stay, so every step here must
 * work both ways. The CI machines have no graphics card: Chromium draws there in software, slowly.
 */

/** Drawn in software, the first picture takes 20 seconds and more (on a graphics card about one). */
const SOFTWARE_START_MS = 60_000;

/** Waits until the live model took over, or returns false where 3D is not available. */
async function liveModel(page: Page): Promise<boolean> {
  const accelerated = await page.evaluate(
    () => document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }) !== null,
  );
  if (accelerated) await expect(page.locator('[data-3d="ready"]')).toBeVisible({ timeout: SOFTWARE_START_MS });
  return accelerated;
}

test('home page: the chosen product comes to the front and opens', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const showcase = page.getByRole('group', { name: 'Товары на витрине' });
  await expect(showcase.getByRole('link', { name: /Ноутбук Vega Pro 16/ })).toBeVisible();

  const bulb = showcase.getByRole('button', { name: 'Показать: Умная лампа' });
  await bulb.click();
  await expect(bulb).toHaveAttribute('aria-pressed', 'true');
  await expectNoSidewaysScroll(page);

  await showcase.getByRole('link', { name: /Умная лампа Lumi E27/ }).click();
  await expect(page).toHaveURL(/\/product\/lumi-e27$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Умная лампа Lumi E27' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('product page: the picture of a clicked card leads to a model that can be turned', async ({ page }) => {
  test.setTimeout(60_000 + SOFTWARE_START_MS);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/catalog?category=laptops');
  await page.getByRole('link', { name: 'Ноутбук Vega 14', exact: true }).click();
  await expect(page).toHaveURL(/\/product\/vega-14$/);
  await expect(page.getByRole('img', { name: 'Ноутбук Vega 14', exact: true }).first()).toBeAttached();

  if (await liveModel(page)) {
    const viewer = page.getByRole('group', { name: '3D-модель: Ноутбук Vega 14' });
    await viewer.getByRole('button', { name: 'Закрыть' }).click();
    await expect(viewer.getByRole('button', { name: 'Открыть' })).toBeVisible();
    await viewer.getByRole('button', { name: 'Повернуть вправо' }).click();
  }
  await expectNoSidewaysScroll(page);
  // Back in the catalog the list is where it was.
  await page.goBack();
  await expect(page.getByRole('link', { name: 'Ноутбук Vega 14', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('less movement: products change only on request', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const showcase = page.getByRole('group', { name: 'Товары на витрине' });
  await expect(showcase.getByRole('link', { name: /Ноутбук Vega Pro 16/ })).toBeVisible();
  await expect(showcase.getByRole('button', { name: /движение/ })).toHaveCount(0);
  await showcase.getByRole('button', { name: 'Показать: Наушники', exact: true }).click();
  await expect(showcase.getByRole('link', { name: /Накладные наушники Bassline 700/ })).toBeVisible();
});

test('the link in the opening leads exactly to the section about the project', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Новинки' }).getByRole('link').first()).toBeAttached();
  await page.getByRole('link', { name: 'Что внутри проекта' }).click();
  await expect(page).toHaveURL(/#about$/);
  const about = page.getByRole('region', { name: 'О проекте' });
  // The page scrolls smoothly and passes the right place on its way: look only once it has stopped.
  let previous = Number.NaN;
  await expect
    .poll(
      async () => {
        const top = (await about.boundingBox())?.y ?? Number.NaN;
        const stopped = top === previous && top < 400;
        previous = top;
        return stopped;
      },
      { intervals: [250] },
    )
    .toBe(true);
  // Below the sticky header, not behind it.
  const header = await page.getByRole('banner').boundingBox();
  expect(previous).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? 0));
});

test('home page: the headphones come apart while scrolling', async ({ page }) => {
  await page.goto('/');
  const apart = page.getByRole('region', { name: 'Разберём наушники' });
  await expect(apart.getByRole('heading', { name: 'Динамик' })).toBeAttached();
  // The visitor can walk through the whole section and reaches what comes after it.
  await apart.scrollIntoViewIfNeeded();
  await expect(apart.getByRole('link', { name: 'Открыть Bassline 700' })).toBeVisible();
  await page.getByRole('heading', { name: 'Новинки' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('list', { name: 'Новинки' }).getByRole('link').first()).toBeVisible();
  await expectNoSidewaysScroll(page);
});
