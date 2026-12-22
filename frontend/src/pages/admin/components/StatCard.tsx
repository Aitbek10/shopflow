import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../../i18n/admin';
import { cn } from '../../../lib/cn';
import { formatNumber } from '../../../lib/format';
import { Icon, Skeleton, type IconName } from '../../../ui';
import styles from './StatCard.module.css';

export interface StatCardProps {
  label: string;
  /** undefined = loading, null = failed to load. */
  value: number | null | undefined;
  icon: IconName;
  to: string;
  /** Small text under the value. */
  note?: ReactNode;
  tone?: 'default' | 'warning';
}

/** Dashboard summary tile: the whole card is a link to the related admin list. */
export function StatCard({ label, value, icon, to, note, tone = 'default' }: StatCardProps) {
  const { t } = useI18n();
  const valueText =
    value === undefined ? t('admin.loading') : value === null ? t('admin.noData') : formatNumber(value);
  return (
    <Link to={to} className={cn(styles.card, tone === 'warning' && styles.warning)} aria-label={`${label}: ${valueText}`}>
      <span className={styles.icon} aria-hidden="true">
        <Icon name={icon} size={22} />
      </span>
      <span className={styles.body} aria-hidden="true">
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>
          {value === undefined ? (
            <Skeleton variant="text" width={56} height="1.75rem" />
          ) : value === null ? (
            '—'
          ) : (
            formatNumber(value)
          )}
        </span>
        {note ? <span className={styles.note}>{note}</span> : null}
      </span>
      <span className={styles.arrow} aria-hidden="true">
        <Icon name="chevronRight" size={18} />
      </span>
    </Link>
  );
}
