import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import styles from './Breadcrumbs.module.css';
import { Icon } from './Icon';

export interface BreadcrumbItem {
  label: string;
  /** Omit for the current page (last item). */
  to?: string;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

/** <nav aria-label="Breadcrumbs"> with the last item marked aria-current="page". */
export function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  const { t } = useI18n();
  if (items.length === 0) return null;
  return (
    <nav aria-label={t('ui.breadcrumbs')} className={className}>
      <ol className={styles.list}>
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className={styles.item}>
              {item.to && !last ? (
                <Link to={item.to} className={styles.link}>
                  {item.label}
                </Link>
              ) : (
                <span className={cn(last && styles.current)} aria-current={last ? 'page' : undefined}>
                  {item.label}
                </span>
              )}
              {last ? null : <Icon name="chevronRight" size={14} className={styles.sep} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
