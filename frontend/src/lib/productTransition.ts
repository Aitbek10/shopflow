import { prefersReducedMotion } from './usePrefersReducedMotion';

/**
 * The picture of a clicked product card grows into the picture of the product page (View
 * Transitions API). Browsers without the API just open the page.
 *
 * <html data-morph>: "out" while the old page is captured, "in" from then until the next ordinary
 * navigation. The product page gives its picture the shared name only for "in", and pages that
 * arrive this way skip their own entrance animation (styles/global.css).
 */
const SHARED_NAME = 'product-picture';
/** The page is shown as it is if the product does not appear in time (a slow first load). */
const PATIENCE_MS = 600;

let arrive: (() => void) | null = null;
let running: Promise<unknown> = Promise.resolve();

/** Resolves when no picture is on its way: heavy work now would make the animation stutter. */
export function productTransitionDone(): Promise<unknown> {
  return running;
}

/** The product page calls this as soon as its picture is in the document. */
export function productPageShown(): void {
  arrive?.();
}

/** An ordinary navigation: the next page plays its entrance animation again. */
export function forgetProductTransition(): void {
  if (!arrive) delete document.documentElement.dataset.morph;
}

export function canMorph(): boolean {
  return typeof document.startViewTransition === 'function' && !prefersReducedMotion() && arrive === null;
}

export function morphToProduct(picture: HTMLElement, navigate: () => void): void {
  const root = document.documentElement;
  root.dataset.morph = 'out';
  picture.style.viewTransitionName = SHARED_NAME;
  const transition = document.startViewTransition(async () => {
    picture.style.viewTransitionName = '';
    root.dataset.morph = 'in';
    const shown = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, PATIENCE_MS);
      arrive = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    navigate();
    await shown;
    arrive = null;
  });
  running = transition.finished.catch(() => undefined);
  // A skipped animation (another navigation, a hidden tab) is not an error.
  transition.ready.catch(() => undefined);
  transition.updateCallbackDone.catch(() => {
    arrive = null;
  });
}
