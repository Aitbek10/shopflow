import { useEffect } from 'react';
import { useLocation } from 'react-router';

/** Scrolls to the top on pathname change (not on query-string changes like filters/pagination). */
export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}
