import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SearchSuggestions } from '../api/types';
import { MAIN_ID } from '../lib/focusMain';
import { mockFetch } from '../test/fetchMock';
import { categoryShort } from '../test/fixtures';
import { renderWithProviders } from '../test/renderWithProviders';
import { SearchCombobox } from './SearchCombobox';
import { moveActiveIndex } from './searchOptions';

const suggestions: SearchSuggestions = {
  products: [
    {
      id: 1,
      name: 'Смартфон Nova X1',
      slug: 'nova-x1',
      price: '24990.00',
      image_url: null,
      category: categoryShort('smartphones'),
    },
    {
      id: 2,
      name: 'Смартфон Orbit 5',
      slug: 'orbit-5',
      price: '19990.00',
      image_url: null,
      category: categoryShort('smartphones'),
    },
  ],
  categories: [categoryShort('smartphones')],
  did_you_mean: null,
};

function setup(body: SearchSuggestions = suggestions) {
  const api = mockFetch([{ path: '/products/suggest', body }]);
  const utils = renderWithProviders(<SearchCombobox id="test-search" />, { route: '/' });
  const input = screen.getByRole('combobox', { name: 'Поиск по каталогу' });
  return { api, input, ...utils };
}

const location = () => decodeURIComponent(screen.getByTestId('location').textContent ?? '');
const activeOption = (input: HTMLElement) => {
  const id = input.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id) : null;
};

describe('SearchCombobox', () => {
  const { scrollIntoView } = Element.prototype;
  afterEach(() => {
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it('is a WAI-ARIA combobox and sends no request for 0-1 characters', async () => {
    const { api, input, user } = setup();
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(document.getElementById(input.getAttribute('aria-controls') ?? '')).toHaveAttribute('role', 'listbox');

    await user.type(input, 'с');
    await new Promise((r) => setTimeout(r, 300));
    expect(api.callsTo('GET', '/products/suggest')).toHaveLength(0);
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.type(input, 'м');
    const listbox = await screen.findByRole('listbox', { name: 'Подсказки поиска' });
    await within(listbox).findByRole('option', { name: /Смартфон Nova X1/ });
    expect(input).toHaveAttribute('aria-expanded', 'true');
    const calls = api.callsTo('GET', '/products/suggest');
    expect(calls).toHaveLength(1); // debounced: one request for the settled text
    expect(calls[0].query.get('q')).toBe('см');
    expect(calls[0].query.get('limit')).toBe('6');

    expect(within(listbox).getByRole('group', { name: 'Товары' })).toBeInTheDocument();
    expect(within(listbox).getByRole('group', { name: 'Категории' })).toBeInTheDocument();
    expect(within(listbox).getByRole('option', { name: /Категория: Смартфоны/ })).toBeInTheDocument();
    expect(within(listbox).getByRole('option', { name: 'Показать все результаты по запросу «см»' })).toBeInTheDocument();
  });

  it('moves through the options with ArrowUp/ArrowDown/Home/End and opens a product with Enter', async () => {
    const { input, user } = setup();
    await user.type(input, 'смарт');
    await screen.findByRole('option', { name: /Смартфон Nova X1/ });

    await user.keyboard('{ArrowDown}');
    expect(activeOption(input)).toHaveTextContent('Смартфон Nova X1');
    expect(activeOption(input)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}');
    expect(activeOption(input)).toHaveTextContent('Смартфон Orbit 5');
    await user.keyboard('{End}');
    expect(activeOption(input)).toHaveTextContent('Показать все результаты');
    await user.keyboard('{ArrowDown}'); // wraps to the first option
    expect(activeOption(input)).toHaveTextContent('Смартфон Nova X1');
    await user.keyboard('{ArrowUp}'); // and back to the last
    expect(activeOption(input)).toHaveTextContent('Показать все результаты');
    await user.keyboard('{Home}{ArrowDown}');
    expect(activeOption(input)).toHaveTextContent('Смартфон Orbit 5');

    await user.keyboard('{Enter}');
    expect(location()).toBe('/product/orbit-5');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('scrolls the option chosen with the keyboard into view, but not the one under the mouse', async () => {
    const scrolled: string[] = [];
    // jsdom has no scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this.textContent ?? '');
    };
    const { input, user } = setup();
    await user.type(input, 'смарт');
    const orbit = await screen.findByRole('option', { name: /Смартфон Orbit 5/ });
    await user.hover(orbit);
    expect(activeOption(input)).toBe(orbit);
    expect(scrolled).toEqual([]);
    await user.keyboard('{End}');
    expect(scrolled).toEqual([expect.stringContaining('Показать все результаты')]);

    // The list is closed and drawn only after the key press.
    await user.keyboard('{Escape}{ArrowDown}');
    expect(scrolled).toEqual([expect.anything(), expect.stringContaining('Смартфон Nova X1')]);
  });

  it('leaves the keys to an input method while it composes a word', async () => {
    const { input, user } = setup();
    await user.type(input, 'смарт');
    await screen.findByRole('option', { name: /Смартфон Nova X1/ });
    fireEvent.keyDown(input, { key: 'ArrowDown', isComposing: true });
    expect(input).not.toHaveAttribute('aria-activedescendant');
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    expect(input).toHaveAttribute('aria-expanded', 'true');
  });

  it('moves the focus to the page content after a choice', async () => {
    mockFetch([{ path: '/products/suggest', body: suggestions }]);
    const { user } = renderWithProviders(
      <>
        <SearchCombobox id="test-search" />
        <main id={MAIN_ID} tabIndex={-1} />
      </>,
    );
    await user.type(screen.getByRole('combobox'), 'смарт');
    await user.click(await screen.findByRole('option', { name: /Смартфон Orbit 5/ }));
    expect(location()).toBe('/product/orbit-5');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('submits the normal catalog search with Enter when no option is active', async () => {
    const { input, user } = setup();
    await user.type(input, 'смарт');
    await screen.findByRole('option', { name: /Смартфон Nova X1/ });
    await user.keyboard('{Enter}');
    expect(location()).toBe('/catalog?q=смарт');
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes with Escape, clears with a second Escape and closes on blur', async () => {
    const { input, user } = setup();
    await user.type(input, 'смарт');
    await screen.findByRole('option', { name: /Смартфон Nova X1/ });
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveValue('смарт');
    await user.keyboard('{ArrowDown}'); // reopens with the first option active
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(activeOption(input)).toHaveTextContent('Смартфон Nova X1');
    await user.keyboard('{Escape}{Escape}');
    expect(input).toHaveValue('');

    await user.type(input, 'смарт');
    await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'true'));
    await user.tab();
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens categories with the mouse', async () => {
    const { input, user } = setup();
    await user.type(input, 'смарт');
    await user.click(await screen.findByRole('option', { name: /Категория: Смартфоны/ }));
    expect(location()).toBe('/catalog?category=smartphones');
  });

  it('offers "Возможно, вы искали" and searches the corrected query', async () => {
    const { input, user } = setup({ ...suggestions, did_you_mean: 'смартфон' });
    await user.type(input, 'cvfhnajy');
    const fix = await screen.findByRole('option', { name: 'Возможно, вы искали: смартфон' });
    expect(screen.getByRole('status')).toHaveTextContent('Возможно, вы искали: смартфон');

    await user.keyboard('{ArrowDown}');
    expect(activeOption(input)).toBe(fix);
    await user.keyboard('{Enter}');
    expect(location()).toBe('/catalog?q=смартфон');
    expect(input).toHaveValue('смартфон');
  });
});

describe('moveActiveIndex', () => {
  it('wraps around and handles an empty list', () => {
    expect(moveActiveIndex(-1, 3, 'ArrowDown')).toBe(0);
    expect(moveActiveIndex(2, 3, 'ArrowDown')).toBe(0);
    expect(moveActiveIndex(-1, 3, 'ArrowUp')).toBe(2);
    expect(moveActiveIndex(1, 3, 'Home')).toBe(0);
    expect(moveActiveIndex(1, 3, 'End')).toBe(2);
    expect(moveActiveIndex(0, 0, 'ArrowDown')).toBe(-1);
  });
});
