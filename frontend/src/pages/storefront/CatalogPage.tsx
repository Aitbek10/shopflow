import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { catalogApi } from '../../api';
import { SUGGEST_QUERY_MAX, type ProductSort } from '../../api/types';
import { useI18n } from '../../i18n';
import { SUGGEST_LIMIT } from '../../layout/searchOptions';
import { useCategories } from '../../layout/useCategories';
import { cn } from '../../lib/cn';
import { pageCount } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { localDescription, localName } from '../../lib/localized';
import {
  Button,
  EmptyState,
  ErrorState,
  Icon,
  Modal,
  PageHeader,
  Pagination,
  Select,
  type BreadcrumbItem,
} from '../../ui';
import styles from './CatalogPage.module.css';
import {
  CATALOG_PAGE_SIZE,
  SORT_OPTIONS,
  activeFilterCount,
  catalogFiltersUrl,
  formatPriceRange,
  hasAnyFilter,
  parseCatalogParams,
  priceRangeError,
  toProductListParams,
  updateFilters,
  type CatalogFilters,
} from './catalogFilters';
import { CatalogFiltersPanel } from './components/CatalogFiltersPanel';
import { ProductGrid, ProductGridSkeleton } from './components/ProductGrid';

interface FilterChip {
  key: string;
  label: string;
  patch: Partial<CatalogFilters>;
}

export default function CatalogPage() {
  const { lang, t, tm, rich } = useI18n();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const filters = useMemo(() => parseCatalogParams(searchParams), [searchParams]);
  const categoriesQuery = useCategories();
  const categories = categoriesQuery.data;
  const category = categories?.find((c) => c.slug === filters.category) ?? null;

  const rangeError = priceRangeError(filters.minPrice, filters.maxPrice);
  const params = useMemo(() => toProductListParams(filters, lang), [filters, lang]);
  const productsQuery = useQuery({
    queryKey: queryKeys.products.list(params),
    queryFn: ({ signal }) => catalogApi.listProducts(params, signal),
    placeholderData: keepPreviousData,
    enabled: rangeError === null,
  });
  const { data, isError, error, refetch, isFetching, isPlaceholderData } = productsQuery;

  // Nothing found for a text query: ask the suggestions endpoint for a corrected spelling
  // (keyboard layout / typo) and offer it as "Did you mean: …".
  const suggestText = filters.q.trim().slice(0, SUGGEST_QUERY_MAX);
  const nothingFound = suggestText !== '' && data !== undefined && !isPlaceholderData && data.total === 0;
  const suggestQuery = useQuery({
    queryKey: queryKeys.products.suggest(suggestText.toLowerCase(), SUGGEST_LIMIT, lang),
    queryFn: ({ signal }) => catalogApi.suggestProducts(suggestText, SUGGEST_LIMIT, lang, signal),
    enabled: nothingFound,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const correction = suggestQuery.data?.did_you_mean?.trim() ?? '';
  const didYouMean =
    nothingFound && correction && correction.toLowerCase() !== suggestText.toLowerCase() ? correction : null;

  const [filtersOpen, setFiltersOpen] = useState(false);
  const resultsHeadingId = useId();
  const sortId = useId();
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);

  const go = (next: CatalogFilters) => navigate(catalogFiltersUrl(next));
  const change = (patch: Partial<CatalogFilters>) => go(updateFilters(filters, patch));
  const reset = () => navigate('/catalog');
  const onPageChange = (page: number) => {
    go({ ...filters, page });
    window.scrollTo({ top: 0 });
    resultsHeadingRef.current?.focus({ preventScroll: true });
  };

  // ---------- Titles ----------
  const q = filters.q;
  const pageName = category ? localName(category) : t('common.catalog');
  const docTitle = q ? t('catalog.searchTitle', { query: q }) : pageName;
  useDocumentTitle(docTitle);

  let title: ReactNode = pageName;
  let description: ReactNode = (category && localDescription(category)) || t('catalog.description');
  if (q) {
    title = rich('catalog.resultsFor', {
      query: <span className={styles.query}>{t('common.quoted', { text: q })}</span>,
    });
    description = category ? t('catalog.inCategory', { category: localName(category) }) : null;
  }

  const breadcrumbs: BreadcrumbItem[] = [{ label: t('common.home'), to: '/' }];
  if (q || category) {
    breadcrumbs.push({ label: t('common.catalog'), to: '/catalog' });
    if (category && q)
      breadcrumbs.push({ label: localName(category), to: catalogFiltersUrl({ ...filters, q: '', page: 1 }) });
    breadcrumbs.push({ label: q ? t('catalog.search') : pageName });
  } else {
    breadcrumbs.push({ label: t('common.catalog') });
  }

  // ---------- Chips ----------
  const chips: FilterChip[] = [];
  if (q) chips.push({ key: 'q', label: t('catalog.chipQuery', { query: q }), patch: { q: '' } });
  if (filters.category) {
    chips.push({
      key: 'category',
      label: t('catalog.chipCategory', { category: category ? localName(category) : filters.category }),
      patch: { category: null },
    });
  }
  if (filters.minPrice || filters.maxPrice) {
    chips.push({
      key: 'price',
      label: t('catalog.chipPrice', { range: formatPriceRange(filters.minPrice, filters.maxPrice) }),
      patch: { minPrice: '', maxPrice: '' },
    });
  }
  if (filters.inStock) chips.push({ key: 'stock', label: t('common.onlyInStock'), patch: { inStock: false } });

  // ---------- Results ----------
  const total = data?.total ?? 0;
  const pages = pageCount(total, CATALOG_PAGE_SIZE);
  const filterCount = activeFilterCount(filters);

  let status: string;
  if (rangeError) status = t('catalog.fixPriceRange');
  else if (!data && isError) status = t('catalog.loadError');
  else if (!data) status = t('catalog.searching');
  else status = t('catalog.found', { count: total });

  let content: ReactNode;
  if (rangeError) {
    content = (
      <EmptyState
        icon="filter"
        title={t('catalog.checkPriceRange')}
        description={tm(rangeError)}
        action={
          <Button variant="secondary" onClick={() => change({ minPrice: '', maxPrice: '' })}>
            {t('catalog.resetPrice')}
          </Button>
        }
      />
    );
  } else if (isError && !isFetching) {
    content = (
      <ErrorState
        title={t('catalog.loadError')}
        error={error}
        onRetry={() => void refetch()}
        action={
          hasAnyFilter(filters) ? (
            <Button variant="ghost" onClick={reset}>
              {t('catalog.resetFilters')}
            </Button>
          ) : undefined
        }
      />
    );
  } else if (!data) {
    content = <ProductGridSkeleton count={CATALOG_PAGE_SIZE} />;
  } else if (data.items.length === 0 && total > 0) {
    content = (
      <EmptyState
        icon="grid"
        title={t('catalog.emptyPage')}
        description={t('catalog.emptyPageText', { items: t('common.productCount', { count: total }) })}
        action={<Button onClick={() => onPageChange(1)}>{t('common.toFirstPage')}</Button>}
      />
    );
  } else if (data.items.length === 0) {
    content = (
      <EmptyState
        icon="search"
        title={t('catalog.nothingFound')}
        description={
          <>
            {didYouMean ? (
              <span className={styles.didYouMean}>
                {rich('catalog.didYouMean', {
                  link: (
                    <Link to={catalogFiltersUrl(updateFilters(filters, { q: didYouMean }))}>
                      {t('common.quoted', { text: didYouMean })}
                    </Link>
                  ),
                })}
              </span>
            ) : null}
            {t(hasAnyFilter(filters) ? 'catalog.tryOther' : 'catalog.noProducts')}
          </>
        }
        action={
          hasAnyFilter(filters) ? (
            <Button onClick={reset} iconLeft={<Icon name="refresh" size={16} />}>
              {t('catalog.resetFilters')}
            </Button>
          ) : undefined
        }
      />
    );
  } else {
    content = (
      <>
        <ProductGrid
          products={data.items}
          highlight={q}
          stale={isPlaceholderData}
          label={t('common.products')}
          eagerCount={3}
        />
        <Pagination
          className={styles.pagination}
          page={filters.page}
          pageCount={pages}
          onPageChange={onPageChange}
          label={t('catalog.pages')}
        />
      </>
    );
  }

  const panelProps = {
    filters,
    categories,
    categoriesLoading: categoriesQuery.isPending,
    categoriesError: categoriesQuery.isError,
    onRetryCategories: () => void categoriesQuery.refetch(),
    onChange: change,
    onReset: reset,
  };

  return (
    <div className="container page">
      <PageHeader title={title} description={description} breadcrumbs={breadcrumbs} />

      <div className={styles.layout}>
        <aside className={styles.sidebar} aria-label={t('catalog.filtersLabel')}>
          <CatalogFiltersPanel {...panelProps} />
        </aside>

        <section className={styles.results} aria-labelledby={resultsHeadingId}>
          <h2 id={resultsHeadingId} ref={resultsHeadingRef} tabIndex={-1} className="visually-hidden">
            {t('common.products')}
          </h2>

          <div className={styles.toolbar}>
            <p className={styles.count} role="status">
              {status}
            </p>
            <div className={styles.controls}>
              <div className={styles.filtersButton}>
                <Button
                  variant="secondary"
                  iconLeft={<Icon name="filter" size={18} />}
                  onClick={() => setFiltersOpen(true)}
                  aria-haspopup="dialog"
                  aria-label={
                    filterCount > 0 ? t('catalog.filtersSelected', { number: filterCount }) : t('catalog.filters')
                  }
                >
                  {t('catalog.filters')}
                  {filterCount > 0 ? (
                    <span className={styles.filterCount} aria-hidden="true">
                      {filterCount}
                    </span>
                  ) : null}
                </Button>
              </div>
              <div className={styles.sort}>
                <label htmlFor={sortId} className={styles.sortLabel}>
                  {t('catalog.sort')}
                </label>
                <Select
                  id={sortId}
                  className={styles.sortSelect}
                  value={filters.sort}
                  options={SORT_OPTIONS.map(({ value, labelKey }) => ({ value, label: t(labelKey) }))}
                  onChange={(e) => change({ sort: e.target.value as ProductSort })}
                />
              </div>
            </div>
          </div>

          {chips.length > 0 ? (
            <ul role="list" className={styles.chips} aria-label={t('catalog.selectedFilters')}>
              {chips.map((chip) => (
                <li key={chip.key}>
                  <button
                    type="button"
                    className={styles.chip}
                    onClick={() => change(chip.patch)}
                    aria-label={t('catalog.removeFilter', { filter: chip.label })}
                  >
                    <span className={styles.chipText}>{chip.label}</span>
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
              {chips.length > 1 ? (
                <li>
                  <button type="button" className={cn(styles.chip, styles.chipClear)} onClick={reset}>
                    {t('catalog.resetAll')}
                  </button>
                </li>
              ) : null}
            </ul>
          ) : null}

          <div className={styles.content}>{content}</div>
        </section>
      </div>

      <Modal
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('catalog.filters')}
        footer={
          <>
            {filterCount > 0 ? (
              <Button variant="ghost" onClick={reset}>
                {t('common.reset')}
              </Button>
            ) : null}
            <Button onClick={() => setFiltersOpen(false)}>
              {data && !rangeError
                ? t('catalog.showProducts', { items: t('common.productCount', { count: total }) })
                : t('catalog.done')}
            </Button>
          </>
        }
      >
        <CatalogFiltersPanel {...panelProps} showReset={false} />
      </Modal>
    </div>
  );
}
