import { expect, expectNoSidewaysScroll, test } from './support/test';
import type { Locator, Page } from '@playwright/test';

/** Prices of the listed products in display order (the <data value> of each card). */
async function prices(cards: Locator): Promise<number[]> {
  const values = await cards.locator('data').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('value')));
  return values.map(Number);
}

/**
 * Turns a filter on. Not check(): the control follows the URL, which changes a moment after the
 * click, and check() wants the new state at once.
 */
async function turnOn(filter: Locator) {
  await filter.click();
  await expect(filter).toBeChecked();
}

/** Runs `change` in the catalog filters: a sidebar on desktop, a dialog on small screens. */
async function inFilters(page: Page, isMobile: boolean, change: (filters: Locator) => Promise<void>) {
  if (!isMobile) {
    await change(page.getByRole('complementary', { name: 'Фильтры каталога' }));
    return;
  }
  await page.getByRole('button', { name: /^Фильтры/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Фильтры' });
  await change(dialog);
  await dialog.getByRole('button', { name: /^Показать \d+ товар/ }).click();
  await expect(dialog).toBeHidden();
}

test('the demo notice is on every page and can only be collapsed', async ({ page }) => {
  const banner = page.getByRole('complementary', { name: 'Демо-проект' });
  for (const path of ['/', '/catalog', '/cart', '/compare']) {
    await page.goto(path);
    await expect(banner).toContainText('Товары вымышленные, заказы не выполняются, оплата не принимается.');
    await expect(page.getByRole('contentinfo')).toContainText('Демо-проект (портфолио). Товары вымышленные');
  }

  await banner.getByRole('button', { name: 'Свернуть' }).click();
  await expect(banner).toContainText('Демо-проект: покупки невозможны');
  await page.reload();
  await expect(banner).toContainText('Демо-проект: покупки невозможны');

  await banner.getByRole('button', { name: 'Подробнее' }).click();
  await expect(banner).toContainText('оплата не принимается');
});

test('the header floats over the page: its paper reaches the top of the window', async ({ page }) => {
  await page.goto('/');
  const opening = page.getByRole('region', { name: 'Электроника, которую приятно выбирать' });
  const top = async () => Math.abs((await opening.boundingBox())?.y ?? Number.NaN);
  await expect.poll(top).toBeLessThan(1);
  // Also when the notice above the header gets smaller.
  await page.getByRole('complementary', { name: 'Демо-проект' }).getByRole('button', { name: 'Свернуть' }).click();
  await expect.poll(top).toBeLessThan(1);
  // The gaps between the islands belong to the page.
  const between = await page.getByRole('banner').evaluate((header) => {
    const row = header.firstElementChild!;
    const [first, second] = [...row.children].map((island) => island.getBoundingClientRect()).filter((box) => box.width > 0);
    return header.contains(document.elementFromPoint((first.right + second.left) / 2, (first.top + first.bottom) / 2));
  });
  expect(between).toBe(false);
});

test('catalog filters narrow the list, live in the URL and can be reset', async ({ page, isMobile }) => {
  await page.goto('/catalog');
  const cards = page.getByRole('list', { name: 'Товары' }).getByRole('article');
  await expect(cards.first()).toBeVisible();

  await test.step('category', async () => {
    await inFilters(page, isMobile, async (filters) => {
      await turnOn(filters.getByRole('radio', { name: 'Аудио' }));
      await expect(page).toHaveURL(/category=audio/);
    });
    await expect(page.getByRole('heading', { level: 1, name: 'Аудио' })).toBeVisible();
    await expect(cards.filter({ hasNotText: 'Аудио' })).toHaveCount(0);
    await expect(cards.filter({ hasText: 'Беспроводные наушники Wave TWS' })).toBeVisible();
  });

  await test.step('price', async () => {
    await inFilters(page, isMobile, async (filters) => {
      await filters.getByRole('textbox', { name: 'до', exact: true }).fill('8000');
      await filters.getByRole('button', { name: 'Применить' }).click();
      await expect(page).toHaveURL(/max_price=8000/);
    });
    await expect(page.getByRole('button', { name: 'Убрать фильтр: Цена: до 8 000 ₽' })).toBeVisible();
    await expect(cards.filter({ hasText: 'Накладные наушники Bassline 700' })).toHaveCount(0);
    expect(Math.max(...(await prices(cards)))).toBeLessThanOrEqual(8000);
  });

  await test.step('sorting', async () => {
    await page.getByRole('combobox', { name: 'Сортировка' }).selectOption({ label: 'Сначала дешевле' });
    await expect(page).toHaveURL(/sort=price_asc/);
    await expect(cards.first()).toContainText('Портативная колонка Boom Mini');
    const sorted = await prices(cards);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
  });

  await test.step('a reload keeps the filters, a reset drops them', async () => {
    await page.reload();
    await expect(page.getByRole('list', { name: 'Выбранные фильтры' }).getByRole('button')).toHaveText([
      'Категория: Аудио',
      /^Цена: до/,
      'Сбросить всё',
    ]);
    await expect(cards.filter({ hasNotText: 'Аудио' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Сбросить всё' }).click();
    await expect(page).toHaveURL(/\/catalog$/);
    await expect(cards.filter({ hasNotText: 'Аудио' })).not.toHaveCount(0);
  });
});

test('"in stock only" hides sold-out products', async ({ page, isMobile }) => {
  await page.goto('/catalog?category=laptops');
  const cards = page.getByRole('list', { name: 'Товары' }).getByRole('article');
  const soldOut = cards.filter({ hasText: 'Нет в наличии' });
  await expect(soldOut.filter({ hasText: 'Игровой ноутбук Orion 15' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'В корзину: Игровой ноутбук Orion 15' })).toBeDisabled();

  await inFilters(page, isMobile, async (filters) => {
    await turnOn(filters.getByRole('switch', { name: 'Только в наличии' }));
    await expect(page).toHaveURL(/in_stock=1/);
  });
  await expect(soldOut).toHaveCount(0);
  await expect(cards.filter({ hasText: 'Ноутбук Vega 14' })).toBeVisible();
});

test('product page: details, similar products and recently viewed', async ({ page }) => {
  await page.goto('/product/nova-x-128gb');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Смартфон Nova X 128 ГБ' })).toBeVisible();
  await expect(main.getByRole('region', { name: 'Описание' })).toContainText('AMOLED');
  await expect(main.getByRole('region', { name: 'Характеристики' }).getByRole('term').first()).toBeVisible();
  await expect(main.getByText('Демо-товар: купить его нельзя.')).toBeVisible();
  // Nothing was viewed before in this browser.
  const recent = main.getByRole('region', { name: 'Вы недавно смотрели' });
  await expect(recent).toHaveCount(0);

  const similar = main.getByRole('region', { name: 'Похожие товары' });
  await expect(similar.getByRole('article', { name: 'Смартфон Nova X Pro 256 ГБ' })).toBeVisible();
  await expect(similar.getByRole('article', { name: 'Смартфон Nova X 128 ГБ', exact: true })).toHaveCount(0);

  await similar.getByRole('link', { name: 'Смартфон Nova X Pro 256 ГБ' }).click();
  await expect(main.getByRole('heading', { level: 1, name: 'Смартфон Nova X Pro 256 ГБ' })).toBeVisible();
  // The history leaves out the product on the screen.
  await expect(recent.getByRole('article')).toHaveCount(1);
  await expect(recent.getByRole('article', { name: 'Смартфон Nova X 128 ГБ' })).toBeVisible();

  await recent.getByRole('button', { name: 'Очистить историю' }).click();
  await expect(recent).toHaveCount(0);
});

test('comparison: specifications side by side, only the differences on demand', async ({ page }) => {
  const lamp = 'Умная лампа Lumi E27';
  const socket = 'Умная розетка Plug Wi-Fi';
  await page.goto('/catalog?category=smart-home');
  for (const name of [lamp, socket]) {
    const toggle = page.getByRole('button', { name: `Сравнить: ${name}` });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  }
  await page
    .getByRole('region', { name: 'Уведомления' })
    .getByRole('listitem')
    .filter({ hasText: socket })
    .getByRole('button', { name: 'Открыть сравнение' })
    .click();

  await expect(page).toHaveURL(/\/compare$/);
  const table = page.getByRole('table', { name: `Сравнение товаров: ${lamp}, ${socket}` });
  await expect(table.getByRole('columnheader')).toHaveCount(3);
  await expect(table.getByRole('row', { name: /^Тип / })).toContainText(['Умная лампа E27, 9 Вт']);
  // The same power supply and connection, but not the same weight.
  const same = [table.getByRole('rowheader', { name: 'Питание' }), table.getByRole('rowheader', { name: 'Подключение' })];
  const different = table.getByRole('rowheader', { name: 'Вес' });
  for (const row of same) await expect(row).toBeVisible();

  const onlyDifferences = page.getByRole('switch', { name: /^Только различия/ });
  await onlyDifferences.check();
  for (const row of same) await expect(row).toHaveCount(0);
  await expect(different).toBeVisible();
  await expect(page.getByText(/^Скрыто одинаковых строк: \d+$/)).toBeVisible();
  await onlyDifferences.uncheck();
  for (const row of same) await expect(row).toBeVisible();

  // The list is kept in this browser.
  await page.reload();
  await expect(table).toBeVisible();
  await page.getByRole('button', { name: `Убрать из сравнения: ${socket}` }).click();
  await expect(table).toHaveCount(0);
  await expect(onlyDifferences).toBeDisabled();
  await page.getByRole('button', { name: 'Очистить сравнение' }).click();
  await expect(page.getByRole('heading', { name: 'Сравнивать пока нечего' })).toBeVisible();
});

test('wide content scrolls inside its own block, never the whole page', async ({ page }) => {
  const slugs = ['nova-x-128gb', 'nova-x-pro-256gb', 'vega-14', 'wave-tws'];
  const ids = await Promise.all(
    slugs.map(async (slug) => {
      const response = await page.request.get(`/api/v1/products/slug/${slug}`);
      await expect(response).toBeOK();
      return ((await response.json()) as { id: number }).id;
    }),
  );
  await page.addInitScript((value) => localStorage.setItem('shopflow.compare.v1', value), JSON.stringify(ids));

  for (const [path, heading] of [
    ['/compare', 'Сравнение товаров'],
    ['/catalog', 'Каталог'],
    ['/product/wave-tws', 'Беспроводные наушники Wave TWS'],
    ['/login', 'Вход'],
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    if (path === '/compare') await expect(page.getByRole('table').getByRole('columnheader')).toHaveCount(slugs.length + 1);
    await expectNoSidewaysScroll(page);
  }
});
