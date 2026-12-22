import { Suspense, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useI18n, type PlainKey } from '../i18n';
import { cn } from '../lib/cn';
import { DEMO_ADMIN_NOTICE_ID } from '../lib/demo';
import { Icon, type IconName } from '../ui/Icon';
import styles from './AppLayout.module.css';
import { PageFallback } from './PageFallback';

const NAV: { to: string; label: PlainKey; icon: IconName; end?: boolean }[] = [
  { to: '/admin', label: 'layout.adminOverview', icon: 'grid', end: true },
  { to: '/admin/stats', label: 'layout.adminStats', icon: 'chart' },
  { to: '/admin/products', label: 'common.products', icon: 'box' },
  { to: '/admin/categories', label: 'common.categories', icon: 'tag' },
  { to: '/admin/orders', label: 'layout.adminOrders', icon: 'package' },
  { to: '/admin/users', label: 'layout.adminUsers', icon: 'users' },
  { to: '/admin/promo-codes', label: 'layout.adminPromoCodes', icon: 'percent' },
  { to: '/admin/reviews', label: 'reviews.title', icon: 'star' },
];

/** Admin area: side navigation (horizontal on small screens) + content. Rendered inside AppLayout. */
export function AdminLayout() {
  const { t, lang } = useI18n();
  const { pathname } = useLocation();
  const { isDemoAdmin } = useAuth();
  const listRef = useRef<HTMLUListElement>(null);

  // On small screens the navigation is a horizontally scrolled row: keep the current section
  // visible (otherwise e.g. "Отзывы" is off-screen and nothing shows where you are).
  useEffect(() => {
    const list = listRef.current;
    if (!list || list.scrollWidth <= list.clientWidth) return;
    const active = list.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!active) return;
    const offset = active.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    list.scrollLeft = Math.max(0, offset - (list.clientWidth - active.offsetWidth) / 2);
    // The labels (and their widths) also change with the language.
  }, [pathname, lang]);

  return (
    <div className={cn('container', styles.admin)}>
      <aside className={styles.side}>
        <p className={styles.sideTitle}>
          <Icon name="shield" size={16} />
          {t('common.adminPanel')}
        </p>
        <nav aria-label={t('layout.adminNav')}>
          <ul ref={listRef} className={styles.sideList}>
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className={styles.sideLink}>
                  <Icon name={item.icon} size={18} />
                  {t(item.label)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className={styles.content}>
        {isDemoAdmin ? (
          // Persistent: mutating controls of every admin page point here with aria-describedby.
          <p id={DEMO_ADMIN_NOTICE_ID} className={styles.demoAdminNotice}>
            <Icon name="shield" size={18} />
            <span>{t('demo.adminNotice')}</span>
          </p>
        ) : null}
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </div>
    </div>
  );
}
