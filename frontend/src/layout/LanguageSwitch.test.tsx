import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../lib/storage';
import { mockFetch } from '../test/fetchMock';
import { categories, makeCartLine, products } from '../test/fixtures';
import { renderWithProviders } from '../test/renderWithProviders';
import { AppLayout } from './AppLayout';

function renderLayout(options: Parameters<typeof renderWithProviders>[1] = {}) {
  mockFetch([{ path: '/categories', body: categories }]);
  return renderWithProviders(<AppLayout />, options);
}

describe('LanguageSwitch', () => {
  it('switches the whole layout from the header and remembers the choice', async () => {
    const { user } = renderLayout({ cart: { items: [makeCartLine(products[0], 3)] } });
    const group = within(screen.getByRole('banner')).getByRole('group', { name: 'Язык интерфейса' });
    const russian = within(group).getByRole('button', { name: /^RU/ });
    const english = within(group).getByRole('button', { name: /^EN/ });
    expect(russian).toHaveAttribute('aria-pressed', 'true');
    expect(english).toHaveAttribute('aria-pressed', 'false');
    // each option is announced in its own language
    expect(english).toHaveAccessibleName('EN — English');
    expect(english).toHaveAttribute('lang', 'en');

    await user.click(english);
    expect(screen.getByRole('group', { name: 'Interface language' })).toBeInTheDocument();
    expect(english).toHaveAttribute('aria-pressed', 'true');
    expect(english).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Cart: 3 products' })).toHaveAttribute('href', '/cart');
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('ShopFlow is a learning pet project');
    expect(within(screen.getByRole('complementary', { name: 'Demo project' })).getByRole('paragraph').textContent).toBe(
      'Demo project (portfolio). Products are fictional, orders are not fulfilled, payments are not accepted.',
    );
    expect(document.documentElement).toHaveAttribute('lang', 'en');
    expect(window.localStorage.getItem(STORAGE_KEYS.lang)).toBe('en');
  });

  it('is available with the keyboard', async () => {
    const { user } = renderLayout();
    screen.getByRole('button', { name: /^RU/ }).focus();
    await user.tab();
    await user.keyboard('{Enter}');
    expect(document.documentElement).toHaveAttribute('lang', 'en');
    await user.tab({ shift: true });
    await user.keyboard(' ');
    expect(document.documentElement).toHaveAttribute('lang', 'ru');
  });

  it('has a visible label in the mobile menu, which stays open after the switch', async () => {
    const { user } = renderLayout();
    await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
    const drawer = screen.getByRole('dialog', { name: 'Меню' });
    expect(within(drawer).getByText('Язык интерфейса')).not.toHaveClass('visually-hidden');
    await user.click(within(drawer).getByRole('button', { name: /^EN/ }));
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();
    expect(within(drawer).getByRole('group', { name: 'Interface language' })).toBeInTheDocument();
    await waitFor(() => expect(within(drawer).getByRole('link', { name: 'Ноутбуки' })).toBeInTheDocument());
  });
});
