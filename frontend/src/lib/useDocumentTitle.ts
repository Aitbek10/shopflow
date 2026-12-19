import { useEffect } from 'react';

export const SITE_NAME = 'ShopFlow';
export const DEFAULT_TITLE = 'ShopFlow — демо интернет-магазина (портфолио)';

/** Sets document.title to "<title> — ShopFlow" (or the default demo title when empty). */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} — ${SITE_NAME}` : DEFAULT_TITLE;
  }, [title]);
}
