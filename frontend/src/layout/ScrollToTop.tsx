import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router';
import { forgetProductTransition } from '../lib/productTransition';

/** Scrolls to the top on pathname change (not on query-string changes like filters/pagination). */
export function ScrollToTop() {
  const { pathname } = useLocation();
  // Before the first paint of the new page: decides whether it plays its entrance animation.
  useLayoutEffect(() => forgetProductTransition(), [pathname]);
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}
