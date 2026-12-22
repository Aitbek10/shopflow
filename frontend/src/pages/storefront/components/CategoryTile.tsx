import { Link } from 'react-router';
import type { CategoryRead } from '../../../api/types';
import { useI18n } from '../../../i18n';
import { catalogUrl } from '../../../lib/catalogUrl';
import { cn } from '../../../lib/cn';
import { productVisualKind, type ProductVisualKind } from '../../../lib/productVisual';
import { Icon, Skeleton } from '../../../ui';
import styles from './CategoryTile.module.css';
import { CATEGORY_ICONS } from './categoryVisual';

const KIND_CLASS: Record<ProductVisualKind, string> = {
  smartphones: styles.smartphones,
  laptops: styles.laptops,
  audio: styles.audio,
  'smart-home': styles.smartHome,
  other: styles.other,
};

/** Category link tile with the category gradient and line icon -> /catalog?category=<slug>. */
export function CategoryTile({ category }: { category: CategoryRead }) {
  const { t } = useI18n();
  const kind = productVisualKind(category.slug);
  return (
    <Link to={catalogUrl({ category: category.slug })} className={cn(styles.tile, KIND_CLASS[kind])}>
      <span className={styles.icon} aria-hidden="true">
        <Icon name={CATEGORY_ICONS[kind]} size={30} strokeWidth={1.6} />
      </span>
      <span className={styles.text}>
        <span className={styles.name}>{category.name}</span>
        {category.description ? <span className={styles.description}>{category.description}</span> : null}
      </span>
      <span className={styles.more} aria-hidden="true">
        {t('home.viewCategory')}
        <Icon name="arrowRight" size={16} />
      </span>
    </Link>
  );
}

export function CategoryTileSkeleton() {
  return <Skeleton className={styles.skeleton} height="auto" radius="var(--radius-lg)" />;
}
