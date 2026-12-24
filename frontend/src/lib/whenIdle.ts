/** Resolves when the browser has nothing more urgent to do (at the latest after `timeout` ms). */
export function whenIdle(timeout = 1200): Promise<void> {
  return new Promise((resolve) => {
    // Safari has no requestIdleCallback: two frames later the page is painted at least.
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => resolve(), { timeout });
    else requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}
