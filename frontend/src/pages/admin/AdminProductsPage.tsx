import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { Link } from 'react-router';
import { catalogApi, errorMessage } from '../../api';
import type { ProductListParams, ProductRead, ProductSort } from '../../api/types';
import { formatCount } from '../../lib/format';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useCategories } from '../../layout/useCategories';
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
import { parseId, useListParams } from './hooks/useListParams';
import shared from './admin.module.css';

export const ADMIN_PRODUCTS_PAGE_SIZE = 20;
const COLUMNS = 6;

type StockFilter = '' | 'in' | 'out';

const STOCK_OPTIONS = [
  { value: 'in', label: 'В наличии' },
  { value: 'out', label: 'Нет в наличии' },
];

const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: 'newest', label: 'Сначала новые' },
  { value: 'name', label: 'По названию' },
  { value: 'price_asc', label: 'Сначала дешевле' },
  { value: 'price_desc', label: 'Сначала дороже' },
];

function parseSort(value: string | null): ProductSort {
  return SORT_OPTIONS.some((o) => o.value === value) ? (value as ProductSort) : 'newest';
}

export default function AdminProductsPage() {
  useDocumentTitle('Товары — админ-панель');
  const toast = useToast();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const { searchParams, page, update, setPage } = useListParams();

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
      toast.success(`Товар «${product.name}» удалён`);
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

  const categoryOptions = (categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }));

  let content;
  if (productsQuery.isError && !data) {
    content = (
      <ErrorState
        title="Не удалось загрузить товары"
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
          title="На этой странице ничего нет"
          description="Похоже, список изменился. Вернитесь на первую страницу."
          action={<Button onClick={() => setPage(1)}>На первую страницу</Button>}
        />
      ) : hasFilters ? (
        <EmptyState
          icon="search"
          title="Ничего не найдено"
          description="Попробуйте изменить запрос или сбросить фильтры."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Сбросить фильтры
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon="box"
          title="Товаров пока нет"
          description="Добавьте первый вымышленный товар для демо-витрины."
          action={
            <LinkButton to="/admin/products/new" iconLeft={<Icon name="plus" size={18} />}>
              Добавить товар
            </LinkButton>
          }
        />
      );
  } else {
    content = (
      <Table
        caption="Товары"
        captionHidden
        minWidth={760}
        aria-busy={productsQuery.isFetching || undefined}
        className={productsQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col">Товар</th>
            <th scope="col">Категория</th>
            <th scope="col" className={tableCell.num}>
              Цена
            </th>
            <th scope="col" className={tableCell.num}>
              Остаток
            </th>
            <th scope="col">Статус</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">Действия</span>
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
                        {product.name}
                      </Link>
                      <span className={shared.mono}>{product.slug}</span>
                    </span>
                  </div>
                </td>
                <td>{product.category ? product.category.name : <span className={tableCell.muted}>Без категории</span>}</td>
                <td className={tableCell.num}>
                  <Price value={product.price} size="sm" />
                </td>
                <td className={tableCell.num}>
                  {product.stock === 0 ? (
                    <span className={shared.stockZero} title="Нет в наличии">
                      <Icon name="alertCircle" size={14} /> 0
                      <span className="visually-hidden"> — нет в наличии</span>
                    </span>
                  ) : (
                    product.stock
                  )}
                </td>
                <td>
                  {product.is_active ? (
                    <Badge tone="green" dot>
                      Активен
                    </Badge>
                  ) : (
                    <Badge tone="gray" dot>
                      Скрыт
                    </Badge>
                  )}
                </td>
                <td className={tableCell.actions}>
                  <LinkButton
                    to={`/admin/products/${product.id}`}
                    variant="secondary"
                    size="sm"
                    iconLeft={<Icon name="edit" size={16} />}
                    aria-label={`Изменить «${product.name}»`}
                  >
                    Изменить
                  </LinkButton>
                  <IconButton
                    label={`Удалить «${product.name}»`}
                    icon={<Icon name="trash" size={18} />}
                    size="sm"
                    onClick={() => setToDelete(product)}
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
        title="Товары"
        description="Все товары демо-витрины, включая скрытые. Данные вымышленные."
        breadcrumbs={[{ label: 'Админ-панель', to: '/admin' }, { label: 'Товары' }]}
        actions={
          <LinkButton to="/admin/products/new" iconLeft={<Icon name="plus" size={18} />}>
            Добавить товар
          </LinkButton>
        }
      />

      <form className={shared.toolbar} role="search" aria-label="Фильтры товаров" onSubmit={(e) => e.preventDefault()}>
        <FormField label="Поиск" className={shared.toolbarGrow}>
          <Input
            type="search"
            value={search}
            maxLength={200}
            placeholder="Название или описание"
            iconLeft={<Icon name="search" size={18} />}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FormField>
        <FormField label="Категория" className={shared.toolbarItem}>
          <Select
            value={categoryId ? String(categoryId) : ''}
            placeholder="Все категории"
            options={categoryOptions}
            onChange={(e) => update({ category: e.target.value })}
          />
        </FormField>
        <FormField label="Наличие" className={shared.toolbarItem}>
          <Select
            value={stock}
            placeholder="Все"
            options={STOCK_OPTIONS}
            onChange={(e) => update({ stock: e.target.value })}
          />
        </FormField>
        <FormField label="Сортировка" className={shared.toolbarItem}>
          <Select
            value={sort}
            options={SORT_OPTIONS}
            onChange={(e) => update({ sort: e.target.value === 'newest' ? null : e.target.value })}
          />
        </FormField>
      </form>

      <div className={shared.summary}>
        <p role="status">
          {data ? `Найдено: ${formatCount(data.total)}` : productsQuery.isPending ? 'Загрузка товаров…' : ''}
        </p>
        {hasFilters ? (
          <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={16} />} onClick={resetFilters}>
            Сбросить фильтры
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
            label="Страницы списка товаров"
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        tone="danger"
        title="Удалить товар?"
        message={
          toDelete
            ? `«${toDelete.name}» будет удалён без возможности восстановления и исчезнет из корзин. В оформленных заказах сохранятся его название и цена. Чтобы временно убрать товар с витрины, лучше снимите отметку «Показывать на витрине».`
            : undefined
        }
        confirmLabel="Удалить"
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
