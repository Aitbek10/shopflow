import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { catalogApi, favoritesApi, isApiError } from '../../api';
import type { ProductRead } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { useFavorites } from '../../favorites/FavoritesContext';
import { useI18n } from '../../i18n';
import { loginPath } from '../../lib/navigation';
import { pageCount, pageToOffset, parsePage } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { Alert, Button, EmptyState, ErrorState, Icon, LinkButton, PageHeader, Pagination, Spinner } from '../../ui';
import { ProductGrid, ProductGridSkeleton } from '../storefront/components/ProductGrid';
import { AccountNav } from './components/AccountNav';
import styles from './FavoritesPage.module.css';

export const FAVORITES_PAGE_SIZE = 12;

function NoFavorites() {
  const { t } = useI18n();
  return (
    <EmptyState
      icon="heart"
      title={t('favorites.emptyTitle')}
      description={t('favorites.emptyText')}
      action={
        <LinkButton to="/catalog" iconRight={<Icon name="arrowRight" size={16} />}>
          {t('common.goToCatalog')}
        </LinkButton>
      }
    />
  );
}

function usePageParam() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get('page'));
  const setPage = (p: number) => {
    const sp = new URLSearchParams(searchParams);
    if (p > 1) sp.set('page', String(p));
    else sp.delete('page');
    setSearchParams(sp);
  };
  return [page, setPage] as const;
}

/** Logged-in user: GET /favorites (server pagination). */
function ServerFavorites() {
  const { t } = useI18n();
  const [page, setPage] = usePageParam();
  const params = { limit: FAVORITES_PAGE_SIZE, offset: pageToOffset(page, FAVORITES_PAGE_SIZE) };
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: queryKeys.favorites.list(params),
    queryFn: ({ signal }) => favoritesApi.listFavorites(params, signal),
    placeholderData: keepPreviousData,
  });

  if (isPending) return <ProductGridSkeleton count={4} variant="wide" label={t('favorites.loading')} />;
  if (isError) {
    return (
      <ErrorState title={t('favorites.loadError')} error={error} onRetry={() => void refetch()} retrying={isFetching} />
    );
  }
  if (data.items.length === 0) {
    if (page > 1 && data.total > 0) {
      return (
        <EmptyState
          icon="heart"
          title={t('catalog.emptyPage')}
          action={<Button onClick={() => setPage(1)}>{t('common.toFirstPage')}</Button>}
        />
      );
    }
    return <NoFavorites />;
  }
  const pages = pageCount(data.total, FAVORITES_PAGE_SIZE);
  return (
    <>
      <p className={styles.summary} role="status">
        {t('favorites.summary', { items: t('common.productCount', { count: data.total }) })}
      </p>
      <ProductGrid products={data.items} variant="wide" stale={isPlaceholderData} label={t('favorites.listLabel')} />
      <Pagination page={Math.min(page, pages)} pageCount={pages} onPageChange={setPage} label={t('favorites.pages')} />
    </>
  );
}

/** Guest: ids from localStorage, products loaded one by one for the current page. */
function GuestFavorites() {
  const { t } = useI18n();
  const favorites = useFavorites();
  const [page, setPage] = usePageParam();
  const pages = pageCount(favorites.count, FAVORITES_PAGE_SIZE);
  const current = Math.min(page, pages);
  const offset = pageToOffset(current, FAVORITES_PAGE_SIZE);
  const ids = favorites.ids.slice(offset, offset + FAVORITES_PAGE_SIZE);

  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: queryKeys.products.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => catalogApi.getProduct(id, signal),
      staleTime: 60 * 1000,
    })),
  });

  if (favorites.count === 0) return <NoFavorites />;
  if (results.some((r) => r.isPending)) {
    return <ProductGridSkeleton count={Math.min(ids.length, 4)} variant="wide" label={t('favorites.loading')} />;
  }
  const products = results.map((r) => r.data).filter((p): p is ProductRead => Boolean(p));
  const goneIds = ids.filter((_, i) => {
    const r = results[i];
    return r.isError && isApiError(r.error) && r.error.status === 404;
  });
  const failed = results.some((r) => r.isError && !(isApiError(r.error) && r.error.status === 404));

  const removeGone = () => {
    for (const id of goneIds) void favorites.toggle(id);
  };

  return (
    <>
      <p className={styles.summary} role="status">
        {t('favorites.summary', { items: t('common.productCount', { count: favorites.count }) })}
      </p>
      {failed ? (
        <ErrorState
          compact
          title={t('favorites.partialError')}
          onRetry={() => results.forEach((r) => r.isError && void r.refetch())}
        />
      ) : null}
      {goneIds.length > 0 ? (
        <Alert tone="info">
          {goneIds.length === 1
            ? t('favorites.goneOne')
            : t('favorites.goneMany', { items: t('common.productCount', { count: goneIds.length }) })}{' '}
          <Button size="sm" variant="secondary" onClick={removeGone}>
            {t('product.favoriteRemove')}
          </Button>
        </Alert>
      ) : null}
      {products.length > 0 ? <ProductGrid products={products} variant="wide" label={t('favorites.listLabel')} /> : null}
      <Pagination page={current} pageCount={pages} onPageChange={setPage} label={t('favorites.pages')} />
    </>
  );
}

export default function FavoritesPage() {
  const { t, rich } = useI18n();
  useDocumentTitle(t('common.favorites'));
  const { status, isAuthenticated } = useAuth();
  const favorites = useFavorites();

  let content;
  if (status === 'loading' || favorites.isMerging) {
    content = <Spinner centered showLabel label={t('favorites.loading')} />;
  } else if (isAuthenticated) {
    content = <ServerFavorites />;
  } else {
    content = (
      <>
        {favorites.count > 0 ? (
          <Alert tone="info">
            {rich('favorites.guestNote', {
              link: (
                <Link to={loginPath('/account/favorites')} className={styles.noticeLink}>
                  {t('favorites.guestLink')}
                </Link>
              ),
            })}
          </Alert>
        ) : null}
        <GuestFavorites />
      </>
    );
  }

  return (
    <div className="container page">
      <PageHeader
        title={t('common.favorites')}
        breadcrumbs={[{ label: t('common.home'), to: '/' }, { label: t('common.favorites') }]}
        description={t('favorites.description')}
      />
      {isAuthenticated ? <AccountNav /> : null}
      <div className={styles.content}>{content}</div>
    </div>
  );
}
