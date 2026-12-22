/**
 * Demo / portfolio facts. This is a pet project: nothing can actually be bought.
 * The texts live in the "demo" namespace of the dictionaries (src/i18n/locales/<lang>/demo.ts).
 */
import type { PlainKey, I18nValue } from '../i18n';
import { formatMoney } from './format';

/** "О проекте" strip (instead of marketing benefits). */
export const PROJECT_FEATURES: { title: PlainKey; text: PlainKey; icon: 'grid' | 'cart' | 'package' | 'shield' }[] = [
  { title: 'demo.featureCatalogTitle', text: 'demo.featureCatalogText', icon: 'grid' },
  { title: 'demo.featureCartTitle', text: 'demo.featureCartText', icon: 'cart' },
  { title: 'demo.featureCheckoutTitle', text: 'demo.featureCheckoutText', icon: 'package' },
  { title: 'demo.featureAdminTitle', text: 'demo.featureAdminText', icon: 'shield' },
];

export const PROJECT_STACK = ['React', 'TypeScript', 'FastAPI', 'PostgreSQL', 'Docker'] as const;

/** Demo promo codes seeded by the backend (shown next to the promo code field so visitors can try them). */
export const DEMO_PROMO_CODES: { code: string; describe: (i18n: Pick<I18nValue, 't' | 'lang'>) => string }[] = [
  { code: 'DEMO10', describe: ({ t }) => t('demo.promoPercent') },
  {
    code: 'WELCOME500',
    describe: ({ t, lang }) => t('demo.promoFixed', { discount: formatMoney(500, lang), min: formatMoney(3000, lang) }),
  },
  { code: 'SUMMER2025', describe: ({ t }) => t('demo.promoExpired') },
];

// ---------- One-click demo accounts ----------

/** id of the demo admin notice (demo.adminNotice): locked controls point to it with aria-describedby. */
export const DEMO_ADMIN_NOTICE_ID = 'demo-admin-notice';
