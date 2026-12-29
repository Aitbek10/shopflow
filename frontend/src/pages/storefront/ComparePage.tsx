import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { catalogApi } from '../../api';
import type { ProductRead } from '../../api/types';
import { COMPARE_MAX } from '../../compare/compareStore';
import { useCompare } from '../../compare/useCompare';
import { useI18n, type I18nValue } from '../../i18n';
import { catalogUrl, productUrl } from '../../lib/catalogUrl';
import { focusMain } from '../../lib/focusMain';
import { formatRating, toNumber } from '../../lib/format';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { localName } from '../../lib/localized';
import {
  Alert,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  LinkButton,
  PageHeader,
  Price,
  ProductImage,
  RatingStars,
  Skeleton,
  Switch,
  useToast,
} from '../../ui';
import styles from './ComparePage.module.css';
import { MISSING_VALUE, buildSpecRows, valuesAreSame } from './compareModel';
import { StockBadge } from './components/StockBadge';
import { useAddToCart } from './hooks/useAddToCart';
import { isPurchasable } from './stock';

interface Row {
  key: string;
  label: string;
  /** Values compared by "Differences only". */
  compareBy: (string | null)[];
  render: (product: ProductRead, index: number) => ReactNode;
}

function stockText(product: ProductRead): string {
  if (!product.is_active) return 'hidden';
  if (product.stock <= 0) return 'out';
  return product.stock <= 5 ? `low-${product.stock}` : 'in';
}

function baseRows(products: ProductRead[], t: I18nValue['t']): Row[] {
  return [
    {
      key: 'price',
      label: t('common.price'),
      compareBy: products.map((p) => String(toNumber(p.price))),
      render: (p) => <Price value={p.price} size="md" />,
    },
    {
      key: 'rating',
      label: t('common.rating'),
      compareBy: products.map((p) => (p.reviews_count > 0 && p.rating_avg ? formatRating(p.rating_avg) : null)),
      render: (p) =>
        p.reviews_count > 0 && p.rating_avg ? (
          <span className={styles.rating}>
            <RatingStars value={p.rating_avg} size={14} />
            <span className={styles.ratingValue}>{formatRating(p.rating_avg)}</span>
            <span className={styles.muted}>({t('common.reviewCount', { count: p.reviews_count })})</span>
          </span>
        ) : (
          <span className={styles.muted}>{t('common.noReviews')}</span>
        ),
    },
    {
      key: 'stock',
      label: t('common.availability'),
      compareBy: products.map(stockText),
      render: (p) => <StockBadge stock={p.stock} isActive={p.is_active} showInStock />,
    },
    {
      key: 'category',
      label: t('common.category'),
      compareBy: products.map((p) => (p.category ? localName(p.category) : null)),
      render: (p) =>
        p.category ? (
          <Link to={catalogUrl({ category: p.category.slug })}>{localName(p.category)}</Link>
        ) : (
          <span className={styles.muted}>{MISSING_VALUE}</span>
        ),
    },
  ];
}

function AddToCartCell({ product }: { product: ProductRead }) {
  const { t } = useI18n();
  const addToCart = useAddToCart();
  const [busy, setBusy] = useState(false);
  const purchasable = isPurchasable(product);
  return (
    <Button
      size="sm"
      fullWidth
      variant={purchasable ? 'primary' : 'secondary'}
      iconLeft={<Icon name="cart" size={16} />}
      disabled={!purchasable}
      loading={busy}
      loadingLabel={t('common.adding')}
      aria-label={t('common.addToCartNamed', { name: localName(product) })}
      title={purchasable ? undefined : t('common.productOutOfStock')}
      onClick={async () => {
        setBusy(true);
        try {
          await addToCart(product, 1);
        } finally {
          setBusy(false);
        }
      }}
    >
      {t('common.addToCart')}
    </Button>
  );
}

function CompareSkeleton({ count }: { count: number }) {
  const { t } = useI18n();
  return (
    <div>
      <p role="status" className="visually-hidden">
        {t('compare.loading')}
      </p>
      <div className={styles.skeleton} aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className={styles.skeletonColumn}>
            <Skeleton width="100%" height="auto" radius="var(--radius-sm)" style={{ aspectRatio: '1 / 1' }} />
            <Skeleton lines={2} />
            <Skeleton variant="text" width="60%" />
            <Skeleton variant="text" width="80%" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ComparePage() {
  const { lang, t } = useI18n();
  useDocumentTitle(t('compare.title'));
  const compare = useCompare();
  const toast = useToast();
  const { ids } = compare;
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const captionId = useId();
  const tableRef = useRef<HTMLDivElement>(null);

  const query = useQuery({
    queryKey: queryKeys.products.byIds(ids),
    queryFn: ({ signal }) => catalogApi.getProductsByIds(ids, signal),
    enabled: ids.length > 0,
    placeholderData: keepPreviousData,
  });

  // Keep the order of the comparison list; a removed product disappears before the refetch.
  const byId = new Map((query.data ?? []).map((p) => [p.id, p]));
  const products = ids.map((id) => byId.get(id)).filter((p): p is ProductRead => p !== undefined);
  const missing = query.data && !query.isPlaceholderData ? ids.filter((id) => !byId.has(id)) : [];

  // The pressed button disappears with its product: the focus goes to the (updated) table.
  const removeProduct = (id: number) => {
    compare.remove(id);
    if (products.length > 1) tableRef.current?.focus({ preventScroll: true });
    else focusMain();
  };

  const removeMissing = () => {
    missing.forEach((id) => compare.remove(id));
    tableRef.current?.focus({ preventScroll: true });
  };

  const clearAll = () => {
    compare.clear();
    focusMain();
    toast.info(t('compare.cleared'));
  };

  const header = (
    <PageHeader
      title={t('compare.title')}
      description={t('compare.description', { max: COMPARE_MAX })}
      breadcrumbs={[{ label: t('common.home'), to: '/' }, { label: t('compare.title') }]}
      actions={
        ids.length > 0 ? (
          <Button variant="secondary" iconLeft={<Icon name="trash" size={16} />} onClick={clearAll}>
            {t('compare.clear')}
          </Button>
        ) : undefined
      }
    />
  );

  if (ids.length === 0) {
    return (
      <div className="container page">
        {header}
        <EmptyState
          icon="compare"
          title={t('compare.emptyTitle')}
          description={t('compare.emptyText', { max: COMPARE_MAX })}
          action={<LinkButton to="/catalog">{t('common.toCatalog')}</LinkButton>}
        />
      </div>
    );
  }

  let content: ReactNode;
  if (query.isError && !query.data) {
    content = (
      <ErrorState
        title={t('compare.loadError')}
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  } else if (!query.data || (products.length === 0 && query.isPlaceholderData)) {
    content = <CompareSkeleton count={ids.length} />;
  } else if (products.length === 0) {
    content = (
      <EmptyState
        icon="compare"
        title={t('compare.goneTitle')}
        description={t('compare.goneText')}
        action={
          <>
            <Button variant="secondary" onClick={clearAll}>
              {t('compare.clear')}
            </Button>
            <LinkButton to="/catalog">{t('common.toCatalog')}</LinkButton>
          </>
        }
      />
    );
  } else {
    const specRows = buildSpecRows(products, lang);
    const rows: Row[] = [
      ...baseRows(products, t),
      ...specRows.map((row): Row => ({
        key: `spec-${row.key}`,
        label: row.name,
        compareBy: row.values,
        render: (_p, index) => {
          const value = row.values[index];
          return value === null ? (
            <span className={styles.muted}>
              <span aria-hidden="true">{MISSING_VALUE}</span>
              <span className="visually-hidden">{t('compare.noData')}</span>
            </span>
          ) : (
            value
          );
        },
      })),
    ];
    const canFilter = products.length > 1;
    const filtering = onlyDifferences && canFilter;
    const visibleRows = filtering ? rows.filter((row) => !valuesAreSame(row.compareBy)) : rows;
    const hiddenCount = rows.length - visibleRows.length;

    content = (
      <>
        {missing.length > 0 ? (
          <Alert tone="info" className={styles.notice}>
            {missing.length === 1
              ? t('compare.missingOne')
              : t('compare.missingMany', { items: t('common.productCount', { count: missing.length }) })}{' '}
            <button type="button" className={styles.inlineButton} onClick={removeMissing}>
              {t('compare.removeMissing')}
            </button>
          </Alert>
        ) : null}

        <div className={styles.toolbar}>
          <p className={styles.count}>
            {t('compare.inCompare', { items: t('common.productCount', { count: products.length }) })}
            {!compare.isFull ? (
              <>
                {' · '}
                <Link to="/catalog">{t('compare.addMore')}</Link>
              </>
            ) : null}
          </p>
          <Switch
            label={t('compare.onlyDifferences')}
            description={
              canFilter
                ? filtering && hiddenCount > 0
                  ? t('compare.hiddenRows', { number: hiddenCount })
                  : t('compare.hideSame')
                : t('compare.needTwo')
            }
            checked={filtering}
            disabled={!canFilter}
            onCheckedChange={setOnlyDifferences}
          />
        </div>

        <div ref={tableRef} className={styles.scroller} role="region" aria-labelledby={captionId} tabIndex={0}>
          <table className={styles.table} style={{ minWidth: `calc(9rem + ${products.length} * 13rem)` }}>
            <caption id={captionId} className="visually-hidden">
              {t('compare.caption', { names: products.map((p) => localName(p)).join(', ') })}
            </caption>
            <thead>
              <tr>
                <th scope="col" className={styles.corner}>
                  <span className="visually-hidden">{t('compare.attribute')}</span>
                </th>
                {products.map((product) => (
                  <th key={product.id} scope="col" className={styles.productHead}>
                    <div className={styles.productCell}>
                      <span className={styles.remove}>
                        <IconButton
                          label={t('compare.removeNamed', { name: localName(product) })}
                          icon={<Icon name="close" size={16} />}
                          size="sm"
                          variant="secondary"
                          round
                          onClick={() => removeProduct(product.id)}
                        />
                      </span>
                      <span className={styles.image} aria-hidden="true">
                        <ProductImage
                          src={product.image_url}
                          alt=""
                          categorySlug={product.category?.slug}
                          aspect="square"
                          rounded="sm"
                        />
                      </span>
                      <Link to={productUrl(product.slug)} className={styles.productLink}>
                        {localName(product)}
                      </Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className={styles.rowHead}>
                    {row.label}
                  </th>
                  {products.map((product, index) => (
                    <td key={product.id}>{row.render(product, index)}</td>
                  ))}
                </tr>
              ))}
              {filtering && visibleRows.length === 0 ? (
                <tr>
                  <th scope="row" className={styles.rowHead}>
                    {t('compare.differences')}
                  </th>
                  <td colSpan={products.length} className={styles.muted}>
                    {t('compare.allSame')}
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className={styles.rowHead}>
                  <span className="visually-hidden">{t('compare.buy')}</span>
                </th>
                {products.map((product) => (
                  <td key={product.id}>
                    <AddToCartCell product={product} />
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className={styles.demoNote}>
          <Icon name="info" size={16} />
          <span>{t('compare.demoNote')}</span>
        </p>
      </>
    );
  }

  return (
    <div className="container page">
      {header}
      {content}
    </div>
  );
}
