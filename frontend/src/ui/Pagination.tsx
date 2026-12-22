import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { pageRange } from '../lib/pagination';
import { Icon } from './Icon';
import styles from './Pagination.module.css';

export interface PaginationProps {
  /** Current page, 1-based. */
  page: number;
  /** Total number of pages (see pageCount(total, limit) in lib/pagination). */
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Pages shown on each side of the current one. Default 1. */
  siblings?: number;
  /** Accessible name of the nav. Default "Страницы". */
  label?: string;
  className?: string;
}

/** Accessible page-based pagination. Renders nothing when there is a single page. */
export function Pagination({
  page,
  pageCount,
  onPageChange,
  siblings = 1,
  label,
  className,
}: PaginationProps) {
  const { t } = useI18n();
  if (pageCount <= 1) return null;
  const current = Math.min(Math.max(1, page), pageCount);
  const go = (p: number) => {
    if (p >= 1 && p <= pageCount && p !== current) onPageChange(p);
  };

  return (
    <nav aria-label={label ?? t('ui.pages')} className={cn(styles.nav, className)}>
      <ul className={styles.list}>
        <li>
          <button
            type="button"
            className={cn(styles.item, styles.arrow)}
            onClick={() => go(current - 1)}
            disabled={current <= 1}
            aria-label={t('ui.previousPage')}
          >
            <Icon name="chevronLeft" size={18} />
            <span className={styles.arrowText} aria-hidden="true">
              {t('ui.previous')}
            </span>
          </button>
        </li>
        {pageRange(current, pageCount, siblings).map((p, i) =>
          p === 'ellipsis' ? (
            <li key={`e${i}`} className={styles.ellipsis} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                className={styles.item}
                onClick={() => go(p)}
                aria-current={p === current ? 'page' : undefined}
                aria-label={t('ui.page', { page: p })}
              >
                {p}
              </button>
            </li>
          ),
        )}
        <li>
          <button
            type="button"
            className={cn(styles.item, styles.arrow)}
            onClick={() => go(current + 1)}
            disabled={current >= pageCount}
            aria-label={t('ui.nextPage')}
          >
            <span className={styles.arrowText} aria-hidden="true">
              {t('ui.next')}
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
        </li>
      </ul>
    </nav>
  );
}
