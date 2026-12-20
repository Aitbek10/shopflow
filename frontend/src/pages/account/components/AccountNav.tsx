import { NavLink } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { cn } from '../../../lib/cn';
import { Icon, type IconName } from '../../../ui';
import styles from './AccountNav.module.css';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

/** Tabs between the account sections (profile / orders / admin panel for admins). */
export function AccountNav() {
  const { isAdmin } = useAuth();
  const items: NavItem[] = [
    { to: '/account', label: 'Профиль', icon: 'user', end: true },
    { to: '/account/orders', label: 'Мои заказы', icon: 'package' },
    { to: '/account/favorites', label: 'Избранное', icon: 'heart' },
    { to: '/cart', label: 'Корзина', icon: 'cart' },
  ];
  if (isAdmin) items.push({ to: '/admin', label: 'Админ-панель', icon: 'shield' });

  return (
    <nav aria-label="Личный кабинет" className={styles.nav}>
      <ul role="list" className={styles.list}>
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) => cn(styles.link, isActive && styles.active)}
            >
              <Icon name={item.icon} size={16} />
              <span>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
