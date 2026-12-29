import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { Link } from 'react-router';
import { catalogApi, errorMessage } from '../../api';
import type { ProductListParams, ProductRead, ProductSort } from '../../api/types';
import { translate, useI18n, type PlainKey } from '../../i18n/admin';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useCategories } from '../../layout/useCategories';
import { localName } from '../../lib/localized';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormField,
  Icon,
  IconButton,
  Input,
  LinkButton,
  PageHeader,
  Pagination,
  Price,
  ProductImage,
  Select,
  Table,
  tableCell,
  useToast,
} from '../../ui';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import { useAdminReadOnly } from './hooks/useAdminReadOnly';
import { parseId, useListParams } from './hooks/useListParams';
import shared from './admin.module.css';

export const ADMIN_PRODUCTS_PAGE_SIZE = 20;
const COLUMNS = 6;

type StockFilter = '' | 'in' | 'out';

const STOCK_OPTIONS: { value: Exclude<StockFilter, ''>; label: PlainKey }[] = [
  { value: 'in', label: 'common.inStock' },
  { value: 'out', label: 'common.outOfStock' },
];

const SORT_OPTIONS: { value: ProductSort; label: PlainKey }[] = [
  { value: 'newest', label: 'catalog.sortNewest' },
  { value: 'name', label: 'catalog.sortName' },
  { value: 'price_asc', label: 'catalog.sortPriceAsc' },
  { value: 'price_desc', label: 'catalog.sortPriceDesc' },
];

function parseSort(value: string | null): ProductSort {
  return SORT_OPTIONS.some((o) => o.value === value) ? (value as ProductSort) : 'newest';
}

export default function AdminProductsPage() {
  const { t } = useI18n();
  useDocumentTitle(t('admin.pageTitle', { section: t('common.products') }));
  const toast = useToast();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const { searchParams, page, update, setPage } = useListParams();
  const { lock } = useAdminReadOnly();

  const q = (searchParams.get('q') ?? '').trim();
  const categoryId = parseId(searchParams.get('category'));
  const stockParam = searchParams.get('stock');
  const stock: StockFilter = stockParam === 'in' || stockParam === 'out' ? stockParam : '';
  const sort = parseSort(searchParams.get('sort'));
  const hasFilters = Boolean(q || categoryId || stock);

  // Search-as-you-type: the input is local, the debounced value goes to ?q= (replacing the entry).
  // Only a NEW debounced value is pushed (not every URL change): otherwise "Сбросить фильтры" would
  // bring back the stale search text while the debounce is still pending.
  const [search, setSearch] = useState(q);
  const debouncedSearch = useDebouncedValue(search.trim(), 350);
  const pushSearch = useEffectEvent((value: string) => {
    if (value !== q) update({ q: value }, { replace: true });
  });
  useEffect(() => {
    pushSearch(debouncedSearch);
  }, [debouncedSearch]);

  const params: ProductListParams = {
    q: q || undefined,
    category_id: categoryId ?? undefined,
    in_stock: stock === '' ? undefined : stock === 'in',
    sort,
    include_inactive: true,
    limit: ADMIN_PRODUCTS_PAGE_SIZE,
    offset: pageToOffset(page, ADMIN_PRODUCTS_PAGE_SIZE),
  };
  const productsQuery = useQuery({
    queryKey: queryKeys.products.list(params),
    queryFn: ({ signal }) => catalogApi.listProducts(params, signal),
    placeholderData: keepPreviousData,
  });
  const data = productsQuery.data;

  const [toDelete, setToDelete] = useState<ProductRead | null>(null);
  const remove = useMutation({
    mutationFn: (product: ProductRead) => catalogApi.deleteProduct(product.id),
    onSuccess: (_data, product) => {
      setToDelete(null);
      queryClient.removeQueries({ queryKey: queryKeys.products.detail(product.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      toast.success(translate('adminProducts.deleted', { name: localName(product) }));
      if (data && data.items.length === 1 && page > 1) setPage(page - 1);
    },
    onError: (error) => {
      setToDelete(null);
      toast.error(errorMessage(error));
    },
  });

  const resetFilters = () => {
    setSearch('');
    update({ q: null, category: null, stock: null });
  };

  const categoryOptions = (categories.data ?? []).map((c) => ({ value: String(c.id), label: localName(c) }));

  let content;
  if (productsQuery.isError && !data) {
    content = (
      <ErrorState
        title={t('catalog.loadError')}
        error={productsQuery.error}
        onRetry={() => void productsQuery.refetch()}
        retrying={productsQuery.isFetching}
      />
    );
  } else if (data && data.items.length === 0) {
    content =
      data.total > 0 ? (
        <EmptyState
          icon="box"
          title={t('admin.emptyPage')}
          description={t('admin.emptyPageText')}
          action={<Button onClick={() => setPage(1)}>{t('admin.toFirstPage')}</Button>}
        />
      ) : hasFilters ? (
        <EmptyState
          icon="search"
          title={t('catalog.nothingFound')}
          description={t('adminProducts.nothingFoundText')}
          action={
            <Button variant="secondary" onClick={resetFilters}>
              {t('catalog.resetFilters')}
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon="box"
          title={t('adminProducts.empty')}
          description={t('adminProducts.emptyText')}
          action={
            <LinkButton to="/admin/products/new" iconLeft={<Icon name="plus" size={18} />}>
              {t('adminProducts.add')}
            </LinkButton>
          }
        />
      );
  } else {
    content = (
      <Table
        caption={t('common.products')}
        captionHidden
        minWidth={760}
        aria-busy={productsQuery.isFetching || undefined}
        className={productsQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col">{t('product.product')}</th>
            <th scope="col">{t('common.category')}</th>
            <th scope="col" className={tableCell.num}>
              {t('common.price')}
            </th>
            <th scope="col" className={tableCell.num}>
              {t('adminProducts.colStock')}
            </th>
            <th scope="col">{t('admin.colStatus')}</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">{t('admin.colActions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {!data ? (
            <TableSkeletonRows columns={COLUMNS} />
          ) : (
            data.items.map((product) => (
              <tr key={product.id}>
                <td>
                  <div className={shared.nameCell}>
                    <span className={shared.thumb}>
                      <ProductImage
                        src={product.image_url}
                        alt=""
                        categorySlug={product.category?.slug}
                        size="sm"
                        rounded="sm"
                      />
                    </span>
                    <span className={shared.nameText}>
                      <Link to={`/admin/products/${product.id}`} className={shared.nameLink}>
                        {localName(product)}
                      </Link>
                      <span className={shared.mono}>{product.slug}</span>
                    </span>
                  </div>
                </td>
                <td>
                  {product.category ? (
                    localName(product.category)
                  ) : (
                    <span className={tableCell.muted}>{t('adminProducts.noCategory')}</span>
                  )}
                </td>
                <td className={tableCell.num}>
                  <Price value={product.price} size="sm" />
                </td>
                <td className={tableCell.num}>
                  {product.stock === 0 ? (
                    <span className={shared.stockZero} title={t('common.outOfStock')}>
                      <Icon name="alertCircle" size={14} /> 0
                      <span className="visually-hidden"> — {t('adminProducts.zeroStock')}</span>
                    </span>
                  ) : (
                    product.stock
                  )}
                </td>
                <td>
                  {product.is_active ? (
                    <Badge tone="green" dot>
                      {t('adminProducts.active')}
                    </Badge>
                  ) : (
                    <Badge tone="gray" dot>
                      {t('adminProducts.hidden')}
                    </Badge>
                  )}
                </td>
                <td className={tableCell.actions}>
                  <LinkButton
                    to={`/admin/products/${product.id}`}
                    variant="secondary"
                    size="sm"
                    iconLeft={<Icon name="edit" size={16} />}
                    aria-label={t('adminProducts.editNamed', { name: localName(product) })}
                  >
                    {t('common.edit')}
                  </LinkButton>
                  <IconButton
                    label={t('adminProducts.deleteNamed', { name: localName(product) })}
                    icon={<Icon name="trash" size={18} />}
                    size="sm"
                    onClick={() => setToDelete(product)}
                    {...lock}
                  />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    );
  }

  return (
    <>
      <PageHeader
        title={t('common.products')}
        description={t('adminProducts.description')}
        breadcrumbs={[{ label: t('common.adminPanel'), to: '/admin' }, { label: t('common.products') }]}
        actions={
          <LinkButton to="/admin/products/new" iconLeft={<Icon name="plus" size={18} />}>
            {t('adminProducts.add')}
          </LinkButton>
        }
      />

      <form
        className={shared.toolbar}
        role="search"
        aria-label={t('adminProducts.filters')}
        onSubmit={(e) => e.preventDefault()}
      >
        <FormField label={t('catalog.search')} className={shared.toolbarGrow}>
          <Input
            type="search"
            value={search}
            maxLength={200}
            placeholder={t('adminProducts.searchPlaceholder')}
            iconLeft={<Icon name="search" size={18} />}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FormField>
        <FormField label={t('common.category')} className={shared.toolbarItem}>
          <Select
            value={categoryId ? String(categoryId) : ''}
            placeholder={t('adminProducts.allCategories')}
            options={categoryOptions}
            onChange={(e) => update({ category: e.target.value })}
          />
        </FormField>
        <FormField label={t('common.availability')} className={shared.toolbarItem}>
          <Select
            value={stock}
            placeholder={t('admin.all')}
            options={STOCK_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
            onChange={(e) => update({ stock: e.target.value })}
          />
        </FormField>
        <FormField label={t('catalog.sort')} className={shared.toolbarItem}>
          <Select
            value={sort}
            options={SORT_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
            onChange={(e) => update({ sort: e.target.value === 'newest' ? null : e.target.value })}
          />
        </FormField>
      </form>

      <div className={shared.summary}>
        <p role="status">
          {data
            ? t('admin.found', { items: t('common.productCount', { count: data.total }) })
            : productsQuery.isPending
              ? t('adminProducts.loading')
              : ''}
        </p>
        {hasFilters ? (
          <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={16} />} onClick={resetFilters}>
            {t('catalog.resetFilters')}
          </Button>
        ) : null}
      </div>

      {content}

      {data && data.total > ADMIN_PRODUCTS_PAGE_SIZE ? (
        <div className={shared.footer}>
          <Pagination
            page={page}
            pageCount={pageCount(data.total, ADMIN_PRODUCTS_PAGE_SIZE)}
            onPageChange={setPage}
            label={t('adminProducts.pages')}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        tone="danger"
        title={t('adminProducts.deleteTitle')}
        message={toDelete ? t('adminProducts.deleteText', { name: localName(toDelete) }) : undefined}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
