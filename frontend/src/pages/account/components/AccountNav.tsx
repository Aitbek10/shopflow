import { NavLink } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { useI18n } from '../../../i18n';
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
  const { t } = useI18n();
  const { isAdmin } = useAuth();
  const items: NavItem[] = [
    { to: '/account', label: t('profile.navProfile'), icon: 'user', end: true },
    { to: '/account/orders', label: t('common.myOrders'), icon: 'package' },
    { to: '/account/favorites', label: t('common.favorites'), icon: 'heart' },
    { to: '/cart', label: t('common.cart'), icon: 'cart' },
  ];
  if (isAdmin) items.push({ to: '/admin', label: t('common.adminPanel'), icon: 'shield' });

  return (
    <nav aria-label={t('profile.navLabel')} className={styles.nav}>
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
