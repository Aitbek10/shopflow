import { Link } from 'react-router';
import type { CategoryRead } from '../../../api/types';
import { useI18n } from '../../../i18n';
import { catalogUrl } from '../../../lib/catalogUrl';
import { cn } from '../../../lib/cn';
import { modelRenderUrl, type ModelSlug } from '../../../lib/productModels';
import { productVisualKind, type ProductVisualKind } from '../../../lib/productVisual';
import { useTilt } from '../../../lib/useTilt';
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

/** Category link tile: a product render on the category backdrop -> /catalog?category=<slug>. */
export function CategoryTile({ category }: { category: CategoryRead }) {
  const { t } = useI18n();
  const description = localDescription(category);
  const kind = productVisualKind(category.slug);
  const product = KIND_PRODUCT[kind];
  const tilt = useTilt<HTMLDivElement>();
  return (
    <div ref={tilt} className={styles.tilt}>
      <Link to={catalogUrl({ category: category.slug })} className={cn(styles.tile, KIND_CLASS[kind])}>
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
            <Icon name={CATEGORY_ICONS[kind]} size={30} strokeWidth={1.6} />
          </span>
        )}
        <span className={styles.text}>
          <span className={styles.name}>{localName(category)}</span>
          {description ? <span className={styles.description}>{description}</span> : null}
        </span>
        <span className={styles.more} aria-hidden="true">
          {t('home.viewCategory')}
          <Icon name="arrowRight" size={16} />
        </span>
      </Link>
    </div>
  );
}

export function CategoryTileSkeleton() {
  return <Skeleton className={styles.skeleton} height="auto" radius="var(--radius-lg)" />;
}
