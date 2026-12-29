import { Link } from 'react-router';
import type { CategoryRead } from '../../../api/types';
import { catalogUrl } from '../../../lib/catalogUrl';
import { cn } from '../../../lib/cn';
import { modelRenderUrl, type ModelSlug } from '../../../lib/productModels';
import { productVisualKind, type ProductVisualKind } from '../../../lib/productVisual';
import { localDescription, localName } from '../../../lib/localized';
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

/** Product that stands for a category (a category added by the admin shows its line icon). */
const KIND_PRODUCT: Partial<Record<ProductVisualKind, ModelSlug>> = {
  smartphones: 'nova-x-pro-256gb',
  laptops: 'vega-14',
  audio: 'boom-mini',
  'smart-home': 'domo-voice',
};

/** A roll of studio paper with a product of the category -> /catalog?category=<slug>. */
export function CategoryTile({ category }: { category: CategoryRead }) {
  const description = localDescription(category);
  const kind = productVisualKind(category.slug);
  const product = KIND_PRODUCT[kind];
  return (
    <Link to={catalogUrl({ category: category.slug })} className={cn(styles.tile, KIND_CLASS[kind])}>
      <span className={styles.text}>
        <span className={styles.name}>{localName(category)}</span>
        {description ? <span className={styles.description}>{description}</span> : null}
      </span>
      {product ? (
        <img
          className={styles.product}
          src={modelRenderUrl(product)}
          alt=""
          width={800}
          height={800}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className={styles.icon} aria-hidden="true">
          <Icon name={CATEGORY_ICONS[kind]} size={64} strokeWidth={1.2} />
        </span>
      )}
    </Link>
  );
}

export function CategoryTileSkeleton() {
  return <Skeleton className={styles.skeleton} height="auto" radius="0" />;
}
