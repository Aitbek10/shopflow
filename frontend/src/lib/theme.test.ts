import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import earlyScript from '../../public/theme.js?raw';
import page from '../../index.html?raw';
import tokens from '../styles/tokens.css?raw';
import { STORAGE_KEYS } from './storage';
import { detectTheme, getTheme, reloadTheme, setTheme, subscribeTheme } from './theme';

let systemDark = false;
let systemListeners: Set<() => void>;

beforeEach(() => {
  systemDark = false;
  systemListeners = new Set();
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        get matches() {
          return query === '(prefers-color-scheme: dark)' && systemDark;
        },
        addEventListener: (_type: string, listener: () => void) => systemListeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) => systemListeners.delete(listener),
      }) as unknown as MediaQueryList,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  document.head.innerHTML = '';
});

const root = document.documentElement;

function systemTurns(dark: boolean) {
  systemDark = dark;
  systemListeners.forEach((listener) => listener());
}

/** The <meta> tags of index.html, and which of them the browser would use. */
function addThemeColors() {
  document.head.innerHTML = page.match(/<meta name="theme-color"[^>]*>/g)!.join('');
  return () =>
    [...document.querySelectorAll('meta')].map((meta) => `${meta.dataset.themeColor}: ${meta.getAttribute('media')}`);
}

describe('theme', () => {
  it('follows the system until the visitor chooses', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);
    expect(getTheme()).toBe('light');
    systemTurns(true);
    expect(getTheme()).toBe('dark');
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(listener).toHaveBeenCalledTimes(1);

    setTheme('light');
    expect(root).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');
    systemTurns(false);
    systemTurns(true);
    expect(getTheme()).toBe('light');
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(systemListeners.size).toBe(0);
  });

  it('notices what the system did before anybody listened', () => {
    window.localStorage.clear();
    reloadTheme();
    expect(getTheme()).toBe('light');
    systemDark = true;
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);
    expect(root).toHaveAttribute('data-theme', 'dark');
    unsubscribe();
    systemDark = false;
    reloadTheme();
  });

  it('follows the other tabs', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);
    window.localStorage.setItem(STORAGE_KEYS.theme, 'dark');
    window.dispatchEvent(new StorageEvent('storage', { key: 'something else' }));
    expect(getTheme()).toBe('light');
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.theme }));
    expect(getTheme()).toBe('dark');
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(getTheme()).toBe('light');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('changes even when nothing can be saved', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    setTheme('dark');
    expect(getTheme()).toBe('dark');
    expect(root).toHaveAttribute('data-theme', 'dark');

    // The choice counts for this visit: the system changing in the evening does not undo it.
    const unsubscribe = subscribeTheme(() => undefined);
    systemTurns(true);
    setTheme('light');
    systemTurns(false);
    systemTurns(true);
    expect(getTheme()).toBe('light');
    unsubscribe();
  });

  it("paints the browser's own bar in the chosen theme", () => {
    const colors = addThemeColors();
    setTheme('dark');
    expect(colors()).toEqual(['light: not all', 'dark: all']);
    setTheme('light');
    expect(colors()).toEqual(['light: all', 'dark: not all']);
  });
});

describe('public/theme.js (before the first paint)', () => {
  const runEarlyScript = () => new Function(earlyScript)();

  it.each([
    { saved: null, dark: false },
    { saved: null, dark: true },
    { saved: 'light', dark: true },
    { saved: 'dark', dark: false },
    { saved: 'broken', dark: true },
    { saved: '', dark: false },
  ])('decides like the storefront: saved $saved, dark system $dark', ({ saved, dark }) => {
    systemDark = dark;
    if (saved !== null) window.localStorage.setItem(STORAGE_KEYS.theme, saved);
    const colors = addThemeColors();
    root.removeAttribute('data-theme');
    runEarlyScript();
    const early = { theme: root.dataset.theme, colors: colors() };
    expect(early.theme).toBe(detectTheme());

    // The storefront itself then changes nothing.
    setTheme(detectTheme() === 'dark' ? 'light' : 'dark');
    setTheme(early.theme as 'light' | 'dark');
    expect({ theme: root.dataset.theme, colors: colors() }).toEqual(early);
  });

  it('works without storage', () => {
    systemDark = true;
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    runEarlyScript();
    expect(root).toHaveAttribute('data-theme', 'dark');
    vi.restoreAllMocks();
    reloadTheme();
  });

  it('runs before the page is painted: a classic script in <head>, after the tags it changes', () => {
    const head = page.slice(0, page.indexOf('</head>'));
    const script = head.indexOf('<script src="/theme.js"></script>');
    expect(script).toBeGreaterThan(head.lastIndexOf('data-theme-color'));
  });
});

describe('tokens.css', () => {
  const [lightPart, darkPart] = tokens.split('@media screen {');
  const colors = (css: string) =>
    [...css.matchAll(/^ +(--(?:color|shadow|stage|gradient|icon)-[\w-]+):/gm)].map(([, name]) => name).sort();

  it('has every colour in both themes', () => {
    const light = colors(lightPart);
    expect(light.length).toBeGreaterThan(50);
    expect(colors(darkPart)).toEqual(light);
  });

  it('prints in the light theme', () => {
    expect(lightPart).not.toContain("data-theme='dark'] {");
    expect(darkPart.trimStart()).toMatch(/^:root\[data-theme='dark'\] \{/);
  });
});
