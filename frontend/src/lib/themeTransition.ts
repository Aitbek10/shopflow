import { flushSync } from 'react-dom';
import { getTheme, setTheme, type Theme } from './theme';
import { prefersReducedMotion } from './usePrefersReducedMotion';

const SPREAD_MS = 560;

let latest: ViewTransition | null = null;
/** Where the latest press leads. The page itself changes a moment later, and a quick second press must undo it. */
let wanted: Theme | null = null;

/**
 * Changes to the other theme: it spreads over the page as a circle from `origin` (the switch).
 * Browsers without the View Transitions API and visitors who prefer less movement get it at once.
 *
 * <html data-theme-change> is there while the circle grows; styles/global.css explains why.
 */
export function toggleTheme(origin: Element): void {
  const theme = (wanted ?? getTheme()) === 'dark' ? 'light' : 'dark';
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    setTheme(theme);
    return;
  }
  const root = document.documentElement;
  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  wanted = theme;
  root.dataset.themeChange = '';
  // The browser takes its picture of the new page right after the callback: React must be done by then.
  const transition = document.startViewTransition(() => flushSync(() => setTheme(theme)));
  latest = transition;
  transition.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: SPREAD_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    // Skipped (a hidden tab, a second press): the theme has changed all the same.
    .catch(() => undefined);
  void transition.finished
    .catch(() => undefined)
    .then(() => {
      if (latest !== transition) return;
      wanted = null;
      delete root.dataset.themeChange;
    });
}
