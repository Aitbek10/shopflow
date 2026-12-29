import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useId, useLayoutEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { catalogApi, isApiError } from '../../api';
import type { Page, ProductRead } from '../../api/types';
import { useCart } from '../../cart/CartContext';
import { CompareButton } from '../../compare/CompareButton';
import { FavoriteButton } from '../../favorites/FavoriteButton';
import { useI18n } from '../../i18n';
import { catalogUrl } from '../../lib/catalogUrl';
import { formatRating } from '../../lib/format';
import { modelSlugFor } from '../../lib/productModels';
import { productPageShown } from '../../lib/productTransition';
import { queryKeys } from '../../lib/queryKeys';
import { recordRecentlyViewed } from '../../lib/recentlyViewed';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { canUse3D } from '../../three/support';
import { localDescription, localName, localSpec } from '../../lib/localized';
import {
  Alert,
  Breadcrumbs,
  Button,
  ErrorState,
  Icon,
  Price,
  ProductImage,
  QuantityStepper,
  RatingStars,
  Skeleton,
  type BreadcrumbItem,
} from '../../ui';
import { NotFoundState } from './components/NotFoundState';
import { ProductViewer } from './components/ProductViewer';
import { ProductReviews, REVIEWS_ANCHOR } from './components/ProductReviews';
import { ProductGrid, ProductGridSkeleton } from './components/ProductGrid';
import { RecentlyViewedSection } from './components/RecentlyViewedSection';
import { StockBadge } from './components/StockBadge';
import { useAddToCart } from './hooks/useAddToCart';
import styles from './ProductPage.module.css';
import { isPurchasable, maxOrderQuantity } from './stock';

const SIMILAR_LIMIT = 4;
const RECENT_LIMIT = 4;

/** Instant render from any cached product list while the product itself loads. */
function findCachedProduct(client: QueryClient, slug: string): ProductRead | undefined {
  for (const [, page] of client.getQueriesData<Page<ProductRead>>({ queryKey: queryKeys.products.lists() })) {
    const found = page?.items?.find((p) => p.slug === slug);
    if (found) return found;
  }
  return undefined;
}

function isNotFound(error: unknown): boolean {
  return isApiError(error) && (error.status === 404 || error.status === 422);
}

export default function ProductPage() {
  const { t } = useI18n();
  const { slug = '' } = useParams();
  const queryClient = useQueryClient();
  const {
    data: product,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery<ProductRead, Error, ProductRead, ReturnType<typeof queryKeys.products.bySlug>>({
    queryKey: queryKeys.products.bySlug(slug),
    queryFn: ({ signal }) => catalogApi.getProductBySlug(slug, signal),
    placeholderData: () => findCachedProduct(queryClient, slug),
    enabled: slug !== '',
  });

  const notFound = slug === '' || (isError && isNotFound(error));
  useDocumentTitle(notFound ? t('product.notFoundTitle') : product ? localName(product) : t('product.product'));

  if (notFound) {
    return (
      <div className="container page">
        <NotFoundState icon="box" title={t('product.notFoundTitle')} description={t('product.notFoundText')} />
      </div>
    );
  }

  if (isError && !product) {
    return (
      <div className="container page">
        <ErrorState title={t('product.loadError')} error={error} onRetry={() => void refetch()} retrying={isFetching} />
      </div>
    );
  }

  if (!product) return <ProductPageSkeleton />;

  return <ProductDetails product={product} />;
}

function ProductDetails({ product }: { product: ProductRead }) {
  const { t, rich } = useI18n();
  const cart = useCart();
  const addToCart = useAddToCart();
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const descriptionId = useId();
  const specsId = useId();

  const purchasable = isPurchasable(product);
  const inCart = cart.getQuantity(product.id);
  const remaining = Math.max(0, maxOrderQuantity(product.stock) - inCart);
  const stepperMax = Math.max(1, remaining);
  const quantity = Math.min(qty, stepperMax);
  const canAdd = purchasable && remaining > 0;
  const pending = busy || cart.isPending(product.id);
  const category = product.category;
  const model = modelSlugFor(product.image_url);

  // The clicked card may be waiting to grow into this page's picture.
  useLayoutEffect(() => productPageShown(), []);

  // Remember the product for "Recently viewed" (hidden products are visible to admins only).
  useEffect(() => {
    if (product.is_active) recordRecentlyViewed(product.id);
  }, [product.id, product.is_active]);

  const onAdd = async () => {
    setBusy(true);
    try {
      const ok = await addToCart(product, quantity);
      if (ok) setQty(1);
    } finally {
      setBusy(false);
    }
  };

  const breadcrumbs: BreadcrumbItem[] = [
    { label: t('common.home'), to: '/' },
    { label: t('common.catalog'), to: '/catalog' },
  ];
  if (category) breadcrumbs.push({ label: localName(category), to: catalogUrl({ category: category.slug }) });
  breadcrumbs.push({ label: localName(product) });

  const paragraphs = localDescription(product)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="container page">
      <Breadcrumbs items={breadcrumbs} className={styles.breadcrumbs} />

      <div className={styles.layout}>
        <div className={styles.gallery}>
          <ProductImage
            src={product.image_url}
            alt={localName(product)}
            categorySlug={category?.slug}
            aspect="square"
            rounded="lg"
            size="lg"
            priority
          />
          {model && canUse3D() ? <ProductViewer slug={model} name={localName(product)} /> : null}
        </div>

        <div className={styles.info}>
          <header className={styles.header}>
            {category ? (
              <Link to={catalogUrl({ category: category.slug })} className={styles.category}>
                {localName(category)}
              </Link>
            ) : null}
            <h1 className={styles.title}>{localName(product)}</h1>
            <a href={`#${REVIEWS_ANCHOR}`} className={styles.ratingLink}>
              {product.reviews_count > 0 && product.rating_avg ? (
                <>
                  <RatingStars value={product.rating_avg} size={16} />
                  <span className={styles.ratingValue}>{formatRating(product.rating_avg)}</span>
                  <span>{t('common.reviewCount', { count: product.reviews_count })}</span>
                </>
              ) : (
                <>
                  <Icon name="star" size={16} />
                  <span>{t('common.noReviews')}</span>
                </>
              )}
            </a>
            <div className={styles.stock}>
              <StockBadge stock={product.stock} isActive={product.is_active} showInStock size="md" />
            </div>
          </header>

          <div className={styles.buyBox}>
            <Price value={product.price} size="xl" />

            {!product.is_active ? (
              <Alert tone="warning" title={t('product.hiddenTitle')}>
                {t('product.hiddenText')}
              </Alert>
            ) : product.stock <= 0 ? (
              <Alert tone="info" title={t('common.outOfStock')}>
                {t('product.soldOutText')}
              </Alert>
            ) : null}

            <div className={styles.buyRow}>
              <div className={styles.quantity}>
                <QuantityStepper
                  value={quantity}
                  onChange={setQty}
                  min={1}
                  max={stepperMax}
                  disabled={!canAdd || pending}
                />
              </div>
              <div className={styles.addButton}>
                <Button
                  size="lg"
                  fullWidth
                  iconLeft={<Icon name="cart" size={20} />}
                  disabled={!canAdd}
                  loading={pending}
                  loadingLabel={t('product.addingToCart')}
                  onClick={onAdd}
                >
                  {t('common.addToCart')}
                </Button>
              </div>
            </div>

            <div className={styles.favoriteRow}>
              <FavoriteButton productId={product.id} productName={localName(product)} variant="button" />
              <CompareButton productId={product.id} productName={localName(product)} variant="button" />
            </div>

            {inCart > 0 ? (
              <p className={styles.inCart}>
                <Icon name="checkCircle" size={18} />
                <span>
                  {rich('product.inCart', {
                    count: inCart,
                    link: (
                      <Link to="/cart" className={styles.cartLink}>
                        {t('common.goToCart')}
                      </Link>
                    ),
                  })}
                </span>
              </p>
            ) : null}
            {purchasable && remaining === 0 ? <p className={styles.limitNote}>{t('product.maxInCart')}</p> : null}

            <p className={styles.demoNote}>
              <Icon name="info" size={16} />
              <span>{t('product.demoNote')}</span>
            </p>
          </div>

          <section className={styles.description} aria-labelledby={descriptionId}>
            <h2 id={descriptionId} className={styles.sectionTitle}>
              {t('product.description')}
            </h2>
            {paragraphs.length > 0 ? (
              paragraphs.map((text, i) => <p key={i}>{text}</p>)
            ) : (
              <p className="muted">{t('product.noDescription')}</p>
            )}
          </section>

          {product.specs.length > 0 ? (
            <section className={styles.description} aria-labelledby={specsId}>
              <h2 id={specsId} className={styles.sectionTitle}>
                {t('product.specs')}
              </h2>
              <dl className={styles.specs}>
                {product.specs.map((spec) => {
                  const { name, value } = localSpec(spec);
                  return (
                    <div key={spec.name} className={styles.spec}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ) : null}
        </div>
      </div>

      <ProductReviews product={product} />

      <SimilarProducts product={product} />

      <RecentlyViewedSection
        excludeId={product.id}
        limit={RECENT_LIMIT}
        className={styles.related}
        titleClassName={styles.sectionTitle}
      />
    </div>
  );
}

/** "Similar products" from GET /products/{id}/similar (hidden while empty or on errors). */
function SimilarProducts({ product }: { product: ProductRead }) {
  const { t } = useI18n();
  const headingId = useId();
  const category = product.category;
  const { data, isPending, isError } = useQuery({
    queryKey: queryKeys.products.similar(product.id, SIMILAR_LIMIT),
    queryFn: ({ signal }) => catalogApi.getSimilarProducts(product.id, SIMILAR_LIMIT, signal),
    staleTime: 60 * 1000,
  });

  const items = data?.filter((p) => p.id !== product.id) ?? [];
  // Similar products are a bonus: hide the section on errors or when there is nothing to show.
  if (isError || (!isPending && items.length === 0)) return null;

  return (
    <section className={styles.related} aria-labelledby={headingId}>
      <div className={styles.relatedHeader}>
        <h2 id={headingId} className={styles.sectionTitle}>
          {t('product.similar')}
        </h2>
        {category ? (
          <Link to={catalogUrl({ category: category.slug })} className={styles.relatedLink}>
            {t('product.allInCategory')}
            <Icon name="arrowRight" size={16} />
          </Link>
        ) : null}
      </div>
      {isPending ? (
        <ProductGridSkeleton count={SIMILAR_LIMIT} variant="wide" label={t('product.loadingSimilar')} />
      ) : (
        <ProductGrid products={items} variant="wide" label={t('product.similar')} />
      )}
    </section>
  );
}

function ProductPageSkeleton() {
  const { t } = useI18n();
  return (
    <div className="container page">
      <p role="status" className="visually-hidden">
        {t('product.loading')}
      </p>
      <div aria-hidden="true">
        <Skeleton variant="text" width="40%" className={styles.breadcrumbs} />
        <div className={styles.layout}>
          <div className={styles.gallery}>
            <Skeleton width="100%" height="auto" radius="var(--radius-lg)" style={{ aspectRatio: '1 / 1' }} />
          </div>
          <div className={styles.info}>
            <div className={styles.header}>
              <Skeleton variant="text" width="25%" />
              <Skeleton height="2.25rem" width="85%" />
              <Skeleton height="1.5rem" width="30%" radius="var(--radius-full)" />
            </div>
            <div className={styles.buyBox}>
              <Skeleton height="2.5rem" width="40%" />
              <Skeleton height="var(--control-height-lg)" width="100%" />
            </div>
            <Skeleton lines={4} />
          </div>
        </div>
      </div>
    </div>
  );
}
