import { useCallback } from 'react';
import { Spring } from './motion';
import { prefersReducedMotion } from './usePrefersReducedMotion';

/**
 * Lets a card lean towards the mouse. Returns a ref callback; the element gets three custom
 * properties for its own CSS: --tilt-x and --tilt-y (-1..1 from the centre) and --lift (0..1 while
 * hovered). Touch screens and visitors who prefer less movement keep a flat card. For plain elements
 * only: the router's <Link> loses the clean-up of a ref callback.
 */
export function useTilt<T extends HTMLElement>(): (element: T | null) => (() => void) | undefined {
  return useCallback((element: T | null) => {
    if (!element) return undefined;
    const x = new Spring(0, 11);
    const y = new Spring(0, 11);
    const lift = new Spring(0, 9);
    let request = 0;
    let last = 0;

    const tick = (now: number) => {
      const dt = last === 0 ? 1 / 60 : Math.min(now - last, 50) / 1000;
      last = now;
      element.style.setProperty('--tilt-x', x.step(dt).toFixed(4));
      element.style.setProperty('--tilt-y', y.step(dt).toFixed(4));
      element.style.setProperty('--lift', lift.step(dt).toFixed(4));
      if (x.settled && y.settled && lift.settled) {
        request = 0;
        last = 0;
        // Flat again: no leftover compositing layer.
        if (lift.value === 0) element.removeAttribute('data-tilting');
      } else {
        request = requestAnimationFrame(tick);
      }
    };
    const wake = () => {
      if (request === 0) request = requestAnimationFrame(tick);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || prefersReducedMotion()) return;
      const box = element.getBoundingClientRect();
      x.target = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1));
      y.target = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1));
      lift.target = 1;
      element.setAttribute('data-tilting', '');
      wake();
    };
    const leave = () => {
      x.target = 0;
      y.target = 0;
      lift.target = 0;
      wake();
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(request);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', leave);
    };
  }, []);
}
