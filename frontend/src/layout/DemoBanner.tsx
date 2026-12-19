import { useState } from 'react';
import { cn } from '../lib/cn';
import { STORAGE_KEYS, sessionStore } from '../lib/storage';
import { Icon } from '../ui/Icon';
import styles from './DemoBanner.module.css';

/**
 * Always-visible demo/portfolio notice above the header on every page.
 * It can only be collapsed to a slim bar for the current browser session - never hidden.
 */
export function DemoBanner() {
  const [collapsed, setCollapsed] = useState(() => sessionStore.get(STORAGE_KEYS.demoBannerCollapsed) === '1');

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    if (next) sessionStore.set(STORAGE_KEYS.demoBannerCollapsed, '1');
    else sessionStore.remove(STORAGE_KEYS.demoBannerCollapsed);
  };

  return (
    <aside className={cn(styles.banner, collapsed && styles.collapsed)} aria-label="Демо-проект">
      <div className={cn('container', styles.inner)}>
        <Icon name="info" size={collapsed ? 16 : 18} className={styles.icon} />
        <p className={styles.text}>
          {collapsed ? (
            <span className={styles.label}>Демо-проект: покупки невозможны</span>
          ) : (
            <>
              <span className={styles.label}>Демо-проект (портфолио).</span> Товары вымышленные, заказы не
              выполняются, оплата не принимается.
            </>
          )}
        </p>
        <button type="button" className={styles.toggle} onClick={toggle} aria-expanded={!collapsed}>
          {collapsed ? 'Подробнее' : 'Свернуть'}
          <Icon name={collapsed ? 'chevronDown' : 'chevronUp'} size={14} />
        </button>
      </div>
    </aside>
  );
}
