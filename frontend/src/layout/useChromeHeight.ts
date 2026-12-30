import { useLayoutEffect, type RefObject } from 'react';

/**
 * Height of everything above <main> (the notice and the islands of the header) as `--chrome` on it,
 * so that a page can draw its backdrop behind them. The notice wraps on phones and can be collapsed.
 */
export function useChromeHeight(main: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = main.current;
    const parent = element?.parentElement;
    if (!element || !parent) return undefined;
    const measure = () => {
      const height = element.getBoundingClientRect().top - parent.getBoundingClientRect().top;
      element.style.setProperty('--chrome', `${height}px`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    for (let above = element.previousElementSibling; above; above = above.previousElementSibling) observer.observe(above);
    return () => observer.disconnect();
  }, [main]);
}
