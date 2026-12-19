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
  label = 'Страницы',
  className,
}: PaginationProps) {
  if (pageCount <= 1) return null;
  const current = Math.min(Math.max(1, page), pageCount);
  const go = (p: number) => {
    if (p >= 1 && p <= pageCount && p !== current) onPageChange(p);
  };

  return (
    <nav aria-label={label} className={cn(styles.nav, className)}>
      <ul className={styles.list}>
        <li>
          <button
            type="button"
            className={cn(styles.item, styles.arrow)}
            onClick={() => go(current - 1)}
            disabled={current <= 1}
            aria-label="Предыдущая страница"
          >
            <Icon name="chevronLeft" size={18} />
            <span className={styles.arrowText} aria-hidden="true">
              Назад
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
                aria-label={`Страница ${p}`}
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
            aria-label="Следующая страница"
          >
            <span className={styles.arrowText} aria-hidden="true">
              Вперёд
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
        </li>
      </ul>
    </nav>
  );
}
