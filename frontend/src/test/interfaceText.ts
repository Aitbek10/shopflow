/** Helpers of the "page in English" tests: is any Russian interface text left on the page? */
/**
 * Everything a person or a screen reader gets from the page (texts, labels, placeholders), without
 * the texts people wrote (`stored`: names of users, reviews, addresses). The catalog is translated,
 * so a Russian name or description of a fixture product on an English page is a mistake.
 */
export function interfaceText(root: HTMLElement, stored: readonly (string | null | undefined)[] = []): string {
  const attributes = [...root.querySelectorAll('*')].flatMap((el) =>
    ['aria-label', 'title', 'alt', 'placeholder'].map((name) => el.getAttribute(name) ?? ''),
  );
  return stored
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => b.length - a.length)
    .reduce((text, value) => text.replaceAll(value, ''), [root.textContent, ...attributes].join('\n'));
}

/** Lines with Cyrillic letters: expect(interfaceText(container).match(CYRILLIC)).toBeNull(). */
export const CYRILLIC = /[^\n]*[а-яё][^\n]*/gi;
