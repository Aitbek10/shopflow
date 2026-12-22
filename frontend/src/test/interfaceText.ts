/** Helpers of the "page in English" tests: is any Russian interface text left on the page? */
import { categories, products } from './fixtures';

/**
 * Everything a person or a screen reader gets from the page (texts, labels, placeholders), without
 * the values stored in the database: the fixture products and categories plus `stored`.
 */
export function interfaceText(root: HTMLElement, stored: readonly (string | null | undefined)[] = []): string {
  const attributes = [...root.querySelectorAll('*')].flatMap((el) =>
    ['aria-label', 'title', 'alt', 'placeholder'].map((name) => el.getAttribute(name) ?? ''),
  );
  const values = [...stored, ...[...products, ...categories].flatMap((item) => [item.description, item.name])];
  return values
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => b.length - a.length)
    .reduce((text, value) => text.replaceAll(value, ''), [root.textContent, ...attributes].join('\n'));
}

/** Lines with Cyrillic letters: expect(interfaceText(container).match(CYRILLIC)).toBeNull(). */
export const CYRILLIC = /[^\n]*[а-яё][^\n]*/gi;
