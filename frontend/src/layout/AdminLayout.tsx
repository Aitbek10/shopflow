import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router';
import { cn } from '../lib/cn';
import { Icon, type IconName } from '../ui/Icon';
import styles from './AppLayout.module.css';
import { PageFallback } from './PageFallback';

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/admin', label: 'Обзор', icon: 'grid', end: true },
  { to: '/admin/products', label: 'Товары', icon: 'box' },
  { to: '/admin/categories', label: 'Категории', icon: 'tag' },
  { to: '/admin/orders', label: 'Заказы', icon: 'package' },
  { to: '/admin/users', label: 'Пользователи', icon: 'users' },
];

/** Admin area: side navigation (horizontal on small screens) + content. Rendered inside AppLayout. */
export function AdminLayout() {
  return (
    <div className={cn('container', styles.admin)}>
      <aside className={styles.side}>
        <p className={styles.sideTitle}>
          <Icon name="shield" size={16} />
          Админ-панель
        </p>
        <nav aria-label="Разделы админ-панели">
          <ul className={styles.sideList}>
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
