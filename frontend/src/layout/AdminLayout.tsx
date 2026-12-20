import { Suspense, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { cn } from '../lib/cn';
import { Icon, type IconName } from '../ui/Icon';
import styles from './AppLayout.module.css';
import { PageFallback } from './PageFallback';

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/admin', label: 'Обзор', icon: 'grid', end: true },
  { to: '/admin/stats', label: 'Статистика', icon: 'chart' },
  { to: '/admin/products', label: 'Товары', icon: 'box' },
  { to: '/admin/categories', label: 'Категории', icon: 'tag' },
  { to: '/admin/orders', label: 'Заказы', icon: 'package' },
  { to: '/admin/users', label: 'Пользователи', icon: 'users' },
  { to: '/admin/promo-codes', label: 'Промокоды', icon: 'percent' },
  { to: '/admin/reviews', label: 'Отзывы', icon: 'star' },
];

/** Admin area: side navigation (horizontal on small screens) + content. Rendered inside AppLayout. */
export function AdminLayout() {
  const { pathname } = useLocation();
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
  }, [pathname]);

  return (
    <div className={cn('container', styles.admin)}>
      <aside className={styles.side}>
        <p className={styles.sideTitle}>
          <Icon name="shield" size={16} />
          Админ-панель
        </p>
        <nav aria-label="Разделы админ-панели">
          <ul ref={listRef} className={styles.sideList}>
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className={styles.sideLink}>
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className={styles.content}>
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </div>
    </div>
  );
}
