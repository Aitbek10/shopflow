import { useEffect } from 'react';
import { useI18n } from '../i18n';

export const SITE_NAME = 'ShopFlow';

/** Sets document.title to "<title> — ShopFlow" (or the default demo title when empty). */
export function useDocumentTitle(title: string | null | undefined): void {
  const { t } = useI18n();
  const fullTitle = title ? `${title} — ${SITE_NAME}` : t('layout.defaultTitle');
  useEffect(() => {
    document.title = fullTitle;
  }, [fullTitle]);
}
