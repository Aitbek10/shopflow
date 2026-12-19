import { Suspense } from 'react';
import { Outlet } from 'react-router';
import styles from './AppLayout.module.css';
import { DemoBanner } from './DemoBanner';
import { Footer } from './Footer';
import { Header } from './Header';
import { PageFallback } from './PageFallback';
import { ScrollToTop } from './ScrollToTop';

/** Global layout for every route: skip link, demo banner, header, <main>, footer. */
export function AppLayout() {
  return (
    <>
      <a href="#main" className={styles.skipLink}>
        Перейти к содержимому
      </a>
      <ScrollToTop />
      <DemoBanner />
      <Header />
      <main id="main" className={styles.main} tabIndex={-1}>
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
