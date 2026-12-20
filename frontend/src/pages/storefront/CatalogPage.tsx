import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { catalogApi } from '../../api';
import type { ProductSort } from '../../api/types';
import { useCategories } from '../../layout/useCategories';
import { cn } from '../../lib/cn';
import { formatCount, plural } from '../../lib/format';
import { pageCount } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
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
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const filters = useMemo(() => parseCatalogParams(searchParams), [searchParams]);
  const categoriesQuery = useCategories();
  const categories = categoriesQuery.data;
  const category = categories?.find((c) => c.slug === filters.category) ?? null;

  const rangeError = priceRangeError(filters.minPrice, filters.maxPrice);
  const params = useMemo(() => toProductListParams(filters), [filters]);
  const productsQuery = useQuery({
    queryKey: queryKeys.products.list(params),
    queryFn: ({ signal }) => catalogApi.listProducts(params, signal),
    placeholderData: keepPreviousData,
    enabled: rangeError === null,
  });
  const { data, isError, error, refetch, isFetching, isPlaceholderData } = productsQuery;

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
  const docTitle = q ? `Поиск: «${q}»` : (category?.name ?? 'Каталог');
  useDocumentTitle(docTitle);

  let title: ReactNode = category?.name ?? 'Каталог';
  let description: ReactNode =
    category?.description ??
    'Вымышленные товары демо-витрины: фильтруйте, сортируйте и складывайте в корзину — по-настоящему здесь ничего не продаётся.';
  if (q) {
    title = (
      <>
        Результаты по запросу <span className={styles.query}>«{q}»</span>
      </>
    );
    description = category ? `В категории «${category.name}»` : null;
  }

  const breadcrumbs: BreadcrumbItem[] = [{ label: 'Главная', to: '/' }];
  if (q || category) {
    breadcrumbs.push({ label: 'Каталог', to: '/catalog' });
    if (category && q) breadcrumbs.push({ label: category.name, to: catalogFiltersUrl({ ...filters, q: '', page: 1 }) });
    breadcrumbs.push({ label: q ? 'Поиск' : (category?.name ?? 'Каталог') });
  } else {
    breadcrumbs.push({ label: 'Каталог' });
  }

  // ---------- Chips ----------
  const chips: FilterChip[] = [];
  if (q) chips.push({ key: 'q', label: `Запрос: «${q}»`, patch: { q: '' } });
  if (filters.category) {
    chips.push({ key: 'category', label: `Категория: ${category?.name ?? filters.category}`, patch: { category: null } });
  }
  if (filters.minPrice || filters.maxPrice) {
    chips.push({
      key: 'price',
      label: `Цена: ${formatPriceRange(filters.minPrice, filters.maxPrice)}`,
      patch: { minPrice: '', maxPrice: '' },
    });
  }
  if (filters.inStock) chips.push({ key: 'stock', label: 'Только в наличии', patch: { inStock: false } });

  // ---------- Results ----------
  const total = data?.total ?? 0;
  const pages = pageCount(total, CATALOG_PAGE_SIZE);
  const filterCount = activeFilterCount(filters);

  let status: string;
  if (rangeError) status = 'Исправьте диапазон цен';
  else if (!data && isError) status = 'Не удалось загрузить товары';
  else if (!data) status = 'Ищем товары…';
  else status = `${plural(total, ['Найден', 'Найдено', 'Найдено'])} ${formatCount(total)}`;

  let content: ReactNode;
  if (rangeError) {
    content = (
      <EmptyState
        icon="filter"
        title="Проверьте диапазон цен"
        description={rangeError}
        action={
          <Button variant="secondary" onClick={() => change({ minPrice: '', maxPrice: '' })}>
            Сбросить цену
          </Button>
        }
      />
    );
  } else if (isError && !isFetching) {
    content = (
      <ErrorState
        title="Не удалось загрузить товары"
        error={error}
        onRetry={() => void refetch()}
        action={
          hasAnyFilter(filters) ? (
            <Button variant="ghost" onClick={reset}>
              Сбросить фильтры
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
        title="На этой странице товаров нет"
        description={`Всего ${formatCount(total)} — они на предыдущих страницах.`}
        action={<Button onClick={() => onPageChange(1)}>К первой странице</Button>}
      />
    );
  } else if (data.items.length === 0) {
    content = (
      <EmptyState
        icon="search"
        title="Ничего не найдено"
        description={
          hasAnyFilter(filters)
            ? 'Попробуйте изменить запрос или ослабить фильтры.'
            : 'В каталоге пока нет товаров.'
        }
        action={
          hasAnyFilter(filters) ? (
            <Button onClick={reset} iconLeft={<Icon name="refresh" size={16} />}>
              Сбросить фильтры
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
          label="Товары"
          eagerCount={3}
        />
        <Pagination
          className={styles.pagination}
          page={filters.page}
          pageCount={pages}
          onPageChange={onPageChange}
          label="Страницы каталога"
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
        <aside className={styles.sidebar} aria-label="Фильтры каталога">
          <CatalogFiltersPanel {...panelProps} />
        </aside>

        <section className={styles.results} aria-labelledby={resultsHeadingId}>
          <h2 id={resultsHeadingId} ref={resultsHeadingRef} tabIndex={-1} className="visually-hidden">
            Товары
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
                  aria-label={filterCount > 0 ? `Фильтры (выбрано: ${filterCount})` : 'Фильтры'}
                >
                  Фильтры
                  {filterCount > 0 ? (
                    <span className={styles.filterCount} aria-hidden="true">
                      {filterCount}
                    </span>
                  ) : null}
                </Button>
              </div>
              <div className={styles.sort}>
                <label htmlFor={sortId} className={styles.sortLabel}>
                  Сортировка
                </label>
                <Select
                  id={sortId}
                  className={styles.sortSelect}
                  value={filters.sort}
                  options={SORT_OPTIONS}
                  onChange={(e) => change({ sort: e.target.value as ProductSort })}
                />
              </div>
            </div>
          </div>

          {chips.length > 0 ? (
            <ul role="list" className={styles.chips} aria-label="Выбранные фильтры">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <button
                    type="button"
                    className={styles.chip}
                    onClick={() => change(chip.patch)}
                    aria-label={`Убрать фильтр: ${chip.label}`}
                  >
                    <span className={styles.chipText}>{chip.label}</span>
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
              {chips.length > 1 ? (
                <li>
                  <button type="button" className={cn(styles.chip, styles.chipClear)} onClick={reset}>
                    Сбросить всё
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
        title="Фильтры"
        footer={
          <>
            {filterCount > 0 ? (
              <Button variant="ghost" onClick={reset}>
                Сбросить
              </Button>
            ) : null}
            <Button onClick={() => setFiltersOpen(false)}>
              {data && !rangeError ? `Показать ${formatCount(total)}` : 'Готово'}
            </Button>
          </>
        }
      >
        <CatalogFiltersPanel {...panelProps} showReset={false} />
      </Modal>
    </div>
  );
}
