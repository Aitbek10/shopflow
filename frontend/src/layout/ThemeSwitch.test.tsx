import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../lib/storage';
import { setTheme } from '../lib/theme';
import { mockFetch } from '../test/fetchMock';
import { categories } from '../test/fixtures';
import { renderWithProviders } from '../test/renderWithProviders';
import { AppLayout } from './AppLayout';

const root = document.documentElement;

function renderLayout(options: Parameters<typeof renderWithProviders>[1] = {}) {
  mockFetch([{ path: '/categories', body: categories }]);
  return renderWithProviders(<AppLayout />, options);
}

const headerSwitch = () => within(screen.getByRole('banner')).getByRole('switch', { name: 'Тёмная тема' });

describe('ThemeSwitch', () => {
  it('changes the theme and remembers the choice', async () => {
    const { user } = renderLayout();
    expect(headerSwitch()).not.toBeChecked();
    expect(headerSwitch()).toHaveAttribute('title', 'Включить тёмную тему');

    await user.click(headerSwitch());
    expect(headerSwitch()).toBeChecked();
    expect(headerSwitch()).toHaveFocus();
    expect(headerSwitch()).toHaveAttribute('title', 'Включить светлую тему');
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(window.localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark');

    await user.keyboard(' ');
    expect(headerSwitch()).not.toBeChecked();
    expect(root).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');
  });

  it('shows a change made elsewhere', () => {
    renderLayout({ lang: 'en' });
    const toggle = within(screen.getByRole('banner')).getByRole('switch', { name: 'Dark theme' });
    act(() => setTheme('dark'));
    expect(toggle).toBeChecked();
  });

  it('has a visible label in the mobile menu, which stays open', async () => {
    const { user } = renderLayout();
    await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
    const drawer = screen.getByRole('dialog', { name: 'Меню' });
    expect(within(drawer).getByText('Тёмная тема')).not.toHaveClass('visually-hidden');
    await user.click(within(drawer).getByRole('switch', { name: 'Тёмная тема' }));
    expect(within(drawer).getByRole('switch', { name: 'Тёмная тема' })).toBeChecked();
    expect(root).toHaveAttribute('data-theme', 'dark');
  });
});

describe('the spreading circle', () => {
  /** jsdom has no view transitions: a stand-in whose steps the test controls. */
  let finish: (() => void)[];
  const animate = vi.fn();

  beforeEach(() => {
    finish = [];
    animate.mockClear();
    root.animate = animate;
    document.startViewTransition = vi.fn((update: () => void) => {
      update();
      return { ready: Promise.resolve(), finished: new Promise<void>((resolve) => finish.push(resolve)) };
    }) as unknown as typeof document.startViewTransition;
  });
  afterEach(() => {
    delete (document as Partial<Document>).startViewTransition;
    delete (root as Partial<HTMLElement>).animate;
    delete root.dataset.themeChange;
    vi.restoreAllMocks();
  });

  it('starts at the switch, and the new theme is complete when the browser looks', async () => {
    const { user } = renderLayout();
    vi.spyOn(headerSwitch(), 'getBoundingClientRect').mockReturnValue(new DOMRect(900, 20, 64, 38));
    vi.mocked(document.startViewTransition).mockImplementation(((update: () => void) => {
      expect(root).toHaveAttribute('data-theme-change');
      update();
      // Not a moment later: this is what the browser takes its picture of.
      expect(root).toHaveAttribute('data-theme', 'dark');
      expect(headerSwitch()).toBeChecked();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    }) as unknown as typeof document.startViewTransition);
    await user.click(headerSwitch());
    await waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    const [{ clipPath }, options] = animate.mock.calls[0] as [{ clipPath: string[] }, KeyframeAnimationOptions];
    expect(clipPath[0]).toBe('circle(0px at 932px 39px)');
    // jsdom's window is 1024 x 768: the farthest corner is the lower left one.
    expect(clipPath[1]).toBe(`circle(${Math.hypot(932, 729)}px at 932px 39px)`);
    expect(options.pseudoElement).toBe('::view-transition-new(root)');
    await waitFor(() => expect(root).not.toHaveAttribute('data-theme-change'));
  });

  it('a second press in the middle wins, and cleans up only at its own end', async () => {
    const { user } = renderLayout();
    await user.click(headerSwitch());
    await user.click(headerSwitch());
    expect(root).toHaveAttribute('data-theme', 'light');
    await act(async () => finish[0]());
    expect(root).toHaveAttribute('data-theme-change');
    await act(async () => finish[1]());
    expect(root).not.toHaveAttribute('data-theme-change');
  });

  it('a second press before the browser has even begun undoes the first', async () => {
    // Browsers call back a frame or more later, after the picture of the old page is taken.
    const updates: (() => void)[] = [];
    vi.mocked(document.startViewTransition).mockImplementation(((update: () => void) => {
      updates.push(update);
      return { ready: new Promise(() => undefined), finished: new Promise(() => undefined) };
    }) as unknown as typeof document.startViewTransition);
    const { user } = renderLayout();
    await user.click(headerSwitch());
    await user.click(headerSwitch());
    act(() => updates.forEach((update) => update()));
    expect(root).toHaveAttribute('data-theme', 'light');
    expect(headerSwitch()).not.toBeChecked();
  });

  it('is left out for visitors who prefer less movement', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query.includes('reduced-motion'),
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    const { user } = renderLayout();
    await user.click(headerSwitch());
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(root).not.toHaveAttribute('data-theme-change');
  });
});
