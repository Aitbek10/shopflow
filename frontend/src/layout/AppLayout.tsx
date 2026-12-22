import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { useI18n } from '../i18n';
import { MAIN_ID } from '../lib/focusMain';
import styles from './AppLayout.module.css';
import { DemoBanner } from './DemoBanner';
import { Footer } from './Footer';
import { Header } from './Header';
import { PageFallback } from './PageFallback';
import { ScrollToTop } from './ScrollToTop';

/** Global layout for every route: skip link, demo banner, header, <main>, footer. */
export function AppLayout() {
  const { t } = useI18n();
  return (
    <>
      <a href={`#${MAIN_ID}`} className={styles.skipLink}>
        {t('layout.skipToContent')}
      </a>
      <ScrollToTop />
      <DemoBanner />
      <Header />
      <main id={MAIN_ID} className={styles.main} tabIndex={-1}>
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
