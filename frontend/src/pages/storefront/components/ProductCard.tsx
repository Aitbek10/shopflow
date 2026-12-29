import { useId, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ProductRead } from '../../../api/types';
import { useCart } from '../../../cart/CartContext';
import { CompareButton } from '../../../compare/CompareButton';
import { FavoriteButton } from '../../../favorites/FavoriteButton';
import { useI18n } from '../../../i18n';
import { productUrl } from '../../../lib/catalogUrl';
import { cn } from '../../../lib/cn';
import { formatRating } from '../../../lib/format';
import { canMorph, morphToProduct } from '../../../lib/productTransition';
import { useTilt } from '../../../lib/useTilt';
import { localName } from '../../../lib/localized';
import { Button, Card, Icon, Price, ProductImage, RatingStars, Skeleton } from '../../../ui';
import { useAddToCart } from '../hooks/useAddToCart';
import { isPurchasable } from '../stock';
import { Highlight } from './Highlight';
import styles from './ProductCard.module.css';
import { StockBadge } from './StockBadge';

export interface ProductCardProps {
  product: ProductRead;
  /** Search query to highlight in the product name. */
  highlight?: string | null;
  /** Heading level of the product name (h3 inside a section with an h2). Default h3. */
  headingAs?: 'h2' | 'h3' | 'h4';
  /** Eager-load the picture (first cards above the fold). */
  priority?: boolean;
  className?: string;
}

/**
 * Product tile: picture (or category placeholder), favorite heart, "Compare" toggle, category, name (the whole card
 * links to the product page), rating, price, stock badge and an "Add to cart" button (disabled when out of stock).
 * Reusable across areas: import { ProductCard } from 'src/pages/storefront/components/ProductCard'.
 */
export function ProductCard({
  product,
  highlight,
  headingAs: Heading = 'h3',
  priority = false,
  className,
}: ProductCardProps) {
  const { t } = useI18n();
  const cart = useCart();
  const addToCart = useAddToCart();
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const navigate = useNavigate();
  const tilt = useTilt<HTMLDivElement>();
  const media = useRef<HTMLDivElement>(null);

  const purchasable = isPurchasable(product);
  const inCart = cart.getQuantity(product.id);
  const pending = busy || cart.isPending(product.id);

  const onAdd = async () => {
    setBusy(true);
    try {
      await addToCart(product, 1);
    } finally {
      setBusy(false);
    }
  };

  // The picture grows into the product page. New tabs and old browsers follow the link as usual.
  const onOpen = (event: MouseEvent<HTMLAnchorElement>) => {
    const plain = event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    if (!plain || event.defaultPrevented || !media.current || !canMorph()) return;
    event.preventDefault();
    morphToProduct(media.current, () => void navigate(productUrl(product.slug)));
  };

  return (
    <div ref={tilt} className={cn(styles.tilt, className)}>
      <Card as="article" padding="none" interactive className={styles.card} aria-labelledby={titleId}>
        <div className={styles.inner}>
          <div ref={media} className={styles.media}>
            <ProductImage
              src={product.image_url}
              alt={localName(product)}
              categorySlug={product.category?.slug}
              rounded="sm"
              priority={priority}
            />
            <span className={styles.badge}>
              <StockBadge stock={product.stock} isActive={product.is_active} />
            </span>
            <span className={styles.favorite}>
              <FavoriteButton productId={product.id} productName={localName(product)} />
              <CompareButton productId={product.id} productName={localName(product)} />
            </span>
          </div>

          <div className={styles.body}>
            {product.category ? <p className={styles.category}>{localName(product.category)}</p> : null}
            <Heading id={titleId} className={styles.title}>
              <Link to={productUrl(product.slug)} className={styles.link} onClick={onOpen}>
                <Highlight text={localName(product)} query={highlight} />
              </Link>
            </Heading>
            {product.reviews_count > 0 && product.rating_avg ? (
              <p className={styles.rating}>
                <RatingStars value={product.rating_avg} size={14} />
                <span className={styles.ratingValue} aria-hidden="true">
                  {formatRating(product.rating_avg)}
                </span>
                <span className={styles.ratingCount}>
                  <span aria-hidden="true">({product.reviews_count})</span>
                  <span className="visually-hidden">, {t('common.reviewCount', { count: product.reviews_count })}</span>
                </span>
              </p>
            ) : null}

            <div className={styles.footer}>
              <div className={styles.priceBlock}>
                <Price value={product.price} size="lg" />
                {inCart > 0 ? (
                  <span className={styles.inCart}>
                    <Icon name="check" size={14} />
                    {t('common.inCartPieces', { count: inCart })}
                  </span>
                ) : null}
              </div>
              <div className={styles.action}>
                <Button
                  size="sm"
                  variant={purchasable ? 'primary' : 'secondary'}
                  fullWidth
                  iconLeft={<Icon name="cart" size={16} />}
                  disabled={!purchasable}
                  loading={pending}
                  loadingLabel={t('common.adding')}
                  onClick={onAdd}
                  aria-label={t('common.addToCartNamed', { name: localName(product) })}
                  title={purchasable ? undefined : t('common.productOutOfStock')}
                >
                  {t('common.addToCart')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

/** Loading placeholder with the same shape as ProductCard (decorative, aria-hidden). */
export function ProductCardSkeleton() {
  return (
    <Card padding="none" aria-hidden="true">
      <div className={styles.inner}>
        <Skeleton width="100%" height="auto" radius="var(--radius-sm)" style={{ aspectRatio: '1 / 1' }} />
        <div className={styles.body}>
          <Skeleton variant="text" width="40%" />
          <Skeleton lines={2} />
          <div className={styles.footer}>
            <Skeleton variant="text" width="45%" height="1.4rem" />
            <Skeleton height="var(--control-height-sm)" width="100%" />
          </div>
        </div>
      </div>
    </Card>
  );
}
