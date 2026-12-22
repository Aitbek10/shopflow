import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { catalogApi } from '../../../api';
import { useI18n } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { focusMain } from '../../../lib/focusMain';
import { queryKeys } from '../../../lib/queryKeys';
import { useRecentlyViewed } from '../../../lib/recentlyViewed';
import { Button, Icon, useToast } from '../../../ui';
import { ProductGrid, ProductGridSkeleton } from './ProductGrid';
import styles from './RecentlyViewedSection.module.css';

export interface RecentlyViewedSectionProps {
  /** Product left out of the list (the one on the current page). */
  excludeId?: number;
  /** How many products to show at most. Default 8. */
  limit?: number;
  className?: string;
  /** Class of the h2 (to match the page's other section titles). */
  titleClassName?: string;
}

/**
 * "Recently viewed": products from this browser's history (localStorage), loaded through
 * /products/by-ids in the remembered order. Hidden when the history is empty or fails to load.
 */
export function RecentlyViewedSection({ excludeId, limit = 8, className, titleClassName }: RecentlyViewedSectionProps) {
  const { t } = useI18n();
  const headingId = useId();
  const toast = useToast();
  const { ids, clear } = useRecentlyViewed();
  // The whole history (at most 12): products that are gone make room for older ones.
  const wanted = ids.filter((id) => id !== excludeId);

  const { data, isPending, isError } = useQuery({
    queryKey: queryKeys.products.byIds(wanted),
    queryFn: ({ signal }) => catalogApi.getProductsByIds(wanted, signal),
    enabled: wanted.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });

  // A bonus section: nothing to show, or the request failed -> no section at all.
  if (wanted.length === 0 || isError) return null;
  // Keep the history order (newest first) whatever order the response has.
  const byId = new Map((data ?? []).map((p) => [p.id, p]));
  const products = wanted
    .map((id) => byId.get(id))
    .filter((p) => p !== undefined)
    .slice(0, limit);
  if (!isPending && products.length === 0) return null;

  const onClear = () => {
    clear();
    focusMain(); // the section, and its button, disappear
    toast.info(t('home.historyCleared'));
  };

  return (
    <section className={cn(styles.section, className)} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h2 id={headingId} className={titleClassName}>
          {t('home.recentlyViewed')}
        </h2>
        <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={16} />} onClick={onClear}>
          {t('home.clearHistory')}
        </Button>
      </div>
      {isPending ? (
        <ProductGridSkeleton
          count={Math.min(wanted.length, 4)}
          variant="wide"
          label={t('home.loadingRecent')}
        />
      ) : (
        <ProductGrid products={products} variant="wide" label={t('home.recentlyViewed')} />
      )}
    </section>
  );
}
