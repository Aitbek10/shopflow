import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link, useParams } from 'react-router';
import { catalogApi, isApiError } from '../../api';
import type { Page, ProductListParams, ProductRead } from '../../api/types';
import { useCart } from '../../cart/CartContext';
import { FavoriteButton } from '../../favorites/FavoriteButton';
import { catalogUrl } from '../../lib/catalogUrl';
import { formatCount, formatRating, REVIEW_FORMS } from '../../lib/format';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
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
import { ProductReviews, REVIEWS_ANCHOR } from './components/ProductReviews';
import { ProductGrid, ProductGridSkeleton } from './components/ProductGrid';
import { StockBadge } from './components/StockBadge';
import { useAddToCart } from './hooks/useAddToCart';
import styles from './ProductPage.module.css';
import { isPurchasable, maxOrderQuantity } from './stock';

const RELATED_LIMIT = 4;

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
  const { slug = '' } = useParams();
  const queryClient = useQueryClient();
  const { data: product, isError, error, refetch, isFetching } = useQuery<ProductRead, Error, ProductRead, ReturnType<typeof queryKeys.products.bySlug>>({
    queryKey: queryKeys.products.bySlug(slug),
    queryFn: ({ signal }) => catalogApi.getProductBySlug(slug, signal),
    placeholderData: () => findCachedProduct(queryClient, slug),
    enabled: slug !== '',
  });

  const notFound = slug === '' || (isError && isNotFound(error));
  useDocumentTitle(notFound ? 'Товар не найден' : (product?.name ?? 'Товар'));

  if (notFound) {
    return (
      <div className="container page">
        <NotFoundState
          icon="box"
          title="Товар не найден"
          description="Возможно, его убрали из демо-каталога или в ссылке опечатка. Загляните в каталог — там много вымышленных гаджетов."
        />
      </div>
    );
  }

  if (isError && !product) {
    return (
      <div className="container page">
        <ErrorState
          title="Не удалось загрузить товар"
          error={error}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      </div>
    );
  }

  if (!product) return <ProductPageSkeleton />;

  return <ProductDetails product={product} />;
}

function ProductDetails({ product }: { product: ProductRead }) {
  const cart = useCart();
  const addToCart = useAddToCart();
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const descriptionId = useId();

  const purchasable = isPurchasable(product);
  const inCart = cart.getQuantity(product.id);
  const remaining = Math.max(0, maxOrderQuantity(product.stock) - inCart);
  const stepperMax = Math.max(1, remaining);
  const quantity = Math.min(qty, stepperMax);
  const canAdd = purchasable && remaining > 0;
  const pending = busy || cart.isPending(product.id);
  const category = product.category;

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
    { label: 'Главная', to: '/' },
    { label: 'Каталог', to: '/catalog' },
  ];
  if (category) breadcrumbs.push({ label: category.name, to: catalogUrl({ category: category.slug }) });
  breadcrumbs.push({ label: product.name });

  const paragraphs = (product.description ?? '')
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
            alt={product.name}
            categorySlug={category?.slug}
            aspect="square"
            rounded="lg"
            size="lg"
            priority
          />
        </div>

        <div className={styles.info}>
          <header className={styles.header}>
            {category ? (
              <Link to={catalogUrl({ category: category.slug })} className={styles.category}>
                {category.name}
              </Link>
            ) : null}
            <h1 className={styles.title}>{product.name}</h1>
            <a href={`#${REVIEWS_ANCHOR}`} className={styles.ratingLink}>
              {product.reviews_count > 0 && product.rating_avg ? (
                <>
                  <RatingStars value={product.rating_avg} size={16} />
                  <span className={styles.ratingValue}>{formatRating(product.rating_avg)}</span>
                  <span>{formatCount(product.reviews_count, REVIEW_FORMS)}</span>
                </>
              ) : (
                <>
                  <Icon name="star" size={16} />
                  <span>Отзывов пока нет</span>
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
              <Alert tone="warning" title="Товар скрыт из каталога">
                Его видят только администраторы, добавить в корзину нельзя.
              </Alert>
            ) : product.stock <= 0 ? (
              <Alert tone="info" title="Нет в наличии">
                Этот товар закончился. Посмотрите похожие товары ниже.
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
                  label="Количество"
                />
              </div>
              <div className={styles.addButton}>
                <Button
                  size="lg"
                  fullWidth
                  iconLeft={<Icon name="cart" size={20} />}
                  disabled={!canAdd}
                  loading={pending}
                  loadingLabel="Добавляем в корзину…"
                  onClick={onAdd}
                >
                  В корзину
                </Button>
              </div>
            </div>

            <div className={styles.favoriteRow}>
              <FavoriteButton productId={product.id} productName={product.name} variant="button" />
            </div>

            {inCart > 0 ? (
              <p className={styles.inCart}>
                <Icon name="checkCircle" size={18} />
                <span>
                  В корзине: {inCart} шт.{' '}
                  <Link to="/cart" className={styles.cartLink}>
                    Перейти в корзину
                  </Link>
                </span>
              </p>
            ) : null}
            {purchasable && remaining === 0 ? (
              <p className={styles.limitNote}>В корзине уже максимальное количество, доступное для заказа.</p>
            ) : null}

            <p className={styles.demoNote}>
              <Icon name="info" size={16} />
              <span>
                Демо-товар: купить его нельзя. Оформление заказа работает в учебном режиме — без оплаты и доставки.
              </span>
            </p>
          </div>

          <section className={styles.description} aria-labelledby={descriptionId}>
            <h2 id={descriptionId} className={styles.sectionTitle}>
              Описание
            </h2>
            {paragraphs.length > 0 ? (
              paragraphs.map((text, i) => <p key={i}>{text}</p>)
            ) : (
              <p className="muted">Описание пока не добавлено.</p>
            )}
          </section>
        </div>
      </div>

      <ProductReviews product={product} />

      {category ? <RelatedProducts product={product} categorySlug={category.slug} /> : null}
    </div>
  );
}

function RelatedProducts({ product, categorySlug }: { product: ProductRead; categorySlug: string }) {
  const headingId = useId();
  const params: ProductListParams = { category_slug: categorySlug, sort: 'newest', limit: RELATED_LIMIT + 1 };
  const { data, isPending, isError } = useQuery({
    queryKey: queryKeys.products.list(params),
    queryFn: ({ signal }) => catalogApi.listProducts(params, signal),
  });

  const items = data?.items.filter((p) => p.id !== product.id).slice(0, RELATED_LIMIT) ?? [];
  // Related products are a bonus: hide the section on errors or when there is nothing to show.
  if (isError || (!isPending && items.length === 0)) return null;

  return (
    <section className={styles.related} aria-labelledby={headingId}>
      <div className={styles.relatedHeader}>
        <h2 id={headingId} className={styles.sectionTitle}>
          Похожие товары
        </h2>
        <Link to={catalogUrl({ category: categorySlug })} className={styles.relatedLink}>
          Все в категории
          <Icon name="arrowRight" size={16} />
        </Link>
      </div>
      {isPending ? (
        <ProductGridSkeleton count={RELATED_LIMIT} variant="wide" label="Загружаем похожие товары…" />
      ) : (
        <ProductGrid products={items} variant="wide" label="Похожие товары" />
      )}
    </section>
  );
}

function ProductPageSkeleton() {
  return (
    <div className="container page">
      <p role="status" className="visually-hidden">
        Загружаем товар…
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
