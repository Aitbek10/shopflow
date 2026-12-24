import type { ProductRead } from '../../../api/types';
import { useI18n } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { ProductCard, ProductCardSkeleton } from './ProductCard';
import styles from './ProductGrid.module.css';

export interface ProductGridProps {
  products: ProductRead[];
  /** "catalog" (next to the filter sidebar: 2/3/4 columns) or "wide" (full width: 2/3/4 columns, roomier). */
  variant?: 'catalog' | 'wide';
  highlight?: string | null;
  headingAs?: 'h2' | 'h3' | 'h4';
  /** Dims the grid while new results load (keepPreviousData). */
  stale?: boolean;
  /** Accessible name of the list. */
  label?: string;
  /** Number of first cards whose pictures load eagerly (above the fold). Default 0. */
  eagerCount?: number;
  className?: string;
}

export function ProductGrid({
  products,
  variant = 'catalog',
  highlight,
  headingAs,
  stale = false,
  label,
  eagerCount = 0,
  className,
}: ProductGridProps) {
  return (
    <ul
      role="list"
      aria-label={label}
      aria-busy={stale || undefined}
      className={cn(styles.grid, styles[variant], stale && styles.stale, className)}
    >
      {products.map((product, index) => (
        <li key={product.id} className={cn('rise', styles.item)}>
          <ProductCard
            product={product}
            highlight={highlight}
            headingAs={headingAs}
            priority={index < eagerCount}
          />
        </li>
      ))}
    </ul>
  );
}

export interface ProductGridSkeletonProps {
  count?: number;
  variant?: 'catalog' | 'wide';
  /** Screen-reader status text. */
  label?: string;
  className?: string;
}

/** Skeleton grid + a polite "Loading…" status for screen readers. */
export function ProductGridSkeleton({
  count = 8,
  variant = 'catalog',
  label,
  className,
}: ProductGridSkeletonProps) {
  const { t } = useI18n();
  return (
    <div className={className}>
      <p role="status" className="visually-hidden">
        {label ?? t('catalog.loading')}
      </p>
      <ul role="list" aria-hidden="true" className={cn(styles.grid, styles[variant])}>
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className={styles.item}>
            <ProductCardSkeleton />
          </li>
        ))}
      </ul>
    </div>
  );
}
