import { expect, test } from './support/test';

test('suggestions appear while typing and open a product from the keyboard', async ({ page }) => {
  await page.goto('/catalog');
  const search = page.getByRole('combobox', { name: 'Поиск по каталогу' });
  await expect(search).toHaveAttribute('aria-expanded', 'false');

  await search.fill('wave');
  const suggestions = page.getByRole('listbox', { name: 'Подсказки поиска' });
  const product = suggestions.getByRole('option', { name: /Беспроводные наушники Wave TWS/ });
  await expect(product).toBeVisible();
  await expect(search).toHaveAttribute('aria-expanded', 'true');

  await search.press('ArrowDown');
  await expect(product).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/product\/wave-tws$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Беспроводные наушники Wave TWS' })).toBeVisible();
  await expect(suggestions).toBeHidden();
});

test('suggestions include categories and lead to the full results', async ({ page }) => {
  await page.goto('/catalog');
  const search = page.getByRole('combobox', { name: 'Поиск по каталогу' });
  const suggestions = page.getByRole('listbox', { name: 'Подсказки поиска' });

  await search.fill('ауд');
  const category = suggestions.getByRole('option', { name: /^Категория: Аудио$/ });
  await expect(category.locator('mark')).toHaveText('Ауд');
  // The highlighted part stays in the line of the name.
  expect((await category.boundingBox())?.height).toBeLessThan(50);
  await category.click();
  // Wait for the page itself: a navigation closes the suggestions of the previous one.
  await expect(page.getByRole('heading', { level: 1, name: 'Аудио' })).toBeVisible();
  await expect(page).toHaveURL(/\/catalog\?category=audio$/);

  await search.fill('наушники');
  await suggestions.getByRole('option', { name: 'Показать все результаты по запросу «наушники»' }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get('q') === 'наушники');
  await expect(page.getByRole('heading', { level: 1, name: 'Результаты по запросу «наушники»' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Товары' }).getByRole('article').first()).toBeVisible();
});

for (const { mistake, query, correction } of [
  { mistake: 'the wrong keyboard layout', query: 'yfeiybrb', correction: /^Возможно, вы искали: наушники$/ },
  { mistake: 'a typo', query: 'наушнки', correction: /^Возможно, вы искали: .*наушники/ },
]) {
  test(`"did you mean" fixes ${mistake}`, async ({ page }) => {
    await page.goto('/catalog');
    const search = page.getByRole('combobox', { name: 'Поиск по каталогу' });
    const suggestions = page.getByRole('listbox', { name: 'Подсказки поиска' });

    await search.fill(query);
    await expect(suggestions.getByRole('option', { name: /наушники (Wave|Bassline)/ }).first()).toBeVisible();
    await suggestions.getByRole('option', { name: correction }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Результаты по запросу .*наушники/ })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Товары' }).getByRole('article').first()).toContainText('наушники');
  });
}

test('an empty search result offers the corrected query', async ({ page }) => {
  await page.goto('/catalog?q=yfeiybrb');
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: '«наушники»' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Результаты по запросу «наушники»' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Товары' }).getByRole('article').first()).toBeVisible();
});
