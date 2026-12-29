import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import { catalogApi, errorMessage } from '../../api';
import type { CategoryRead } from '../../api/types';
import { translate, useI18n } from '../../i18n/admin';
import { formatDate } from '../../lib/format';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useCategories } from '../../layout/useCategories';
import { localDescription, localName } from '../../lib/localized';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  PageHeader,
  Skeleton,
  Table,
  tableCell,
  useToast,
} from '../../ui';
import { CategoryForm } from './components/CategoryForm';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import { useAdminReadOnly } from './hooks/useAdminReadOnly';
import shared from './admin.module.css';
import styles from './AdminCategoriesPage.module.css';

function countParams(categoryId: number) {
  return { category_id: categoryId, include_inactive: true, limit: 1 } as const;
}

export default function AdminCategoriesPage() {
  const { t } = useI18n();
  useDocumentTitle(t('admin.pageTitle', { section: t('common.categories') }));
  const toast = useToast();
  const queryClient = useQueryClient();
  const categoriesQuery = useCategories();
  const categories = categoriesQuery.data ?? [];
  const { lock } = useAdminReadOnly();

  // Number of products (including hidden ones) per category: one cheap limit=1 request each.
  const counts = useQueries({
    queries: categories.map((c) => ({
      queryKey: queryKeys.products.list(countParams(c.id)),
      queryFn: ({ signal }: { signal: AbortSignal }) => catalogApi.listProducts(countParams(c.id), signal),
      staleTime: 30_000,
    })),
  });
  const countFor = (index: number): number | null | undefined => {
    const q = counts[index];
    if (!q || q.isPending) return undefined;
    return q.data ? q.data.total : null;
  };

  const [editingId, setEditingId] = useState<number | null>(null);
  const editing = categories.find((c) => c.id === editingId);
  const [createKey, setCreateKey] = useState(0);
  const [toDelete, setToDelete] = useState<{ category: CategoryRead; count: number | null | undefined } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const focusRowAction = (id: number) => {
    document.querySelector<HTMLElement>(`[data-edit-category="${id}"]`)?.focus();
  };

  const startEdit = (category: CategoryRead) => {
    flushSync(() => setEditingId(category.id));
    nameRef.current?.focus();
  };

  const stopEdit = () => {
    const id = editingId;
    setEditingId(null);
    if (id !== null) window.setTimeout(() => focusRowAction(id), 0);
  };

  const onSaved = (saved: CategoryRead, mode: 'create' | 'update') => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    if (mode === 'create') {
      toast.success(translate('adminCategories.added', { name: localName(saved) }));
      setCreateKey((k) => k + 1);
    } else {
      toast.success(translate('adminCategories.saved', { name: localName(saved) }));
      stopEdit();
    }
  };

  const remove = useMutation({
    mutationFn: (category: CategoryRead) => catalogApi.deleteCategory(category.id),
    onSuccess: (_data, category) => {
      setToDelete(null);
      if (editingId === category.id) setEditingId(null);
      queryClient.setQueryData<CategoryRead[]>(queryKeys.categories.list(), (old) =>
        old?.filter((c) => c.id !== category.id),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      toast.success(translate('adminCategories.deleted', { name: localName(category) }));
    },
    onError: (error) => {
      setToDelete(null);
      toast.error(errorMessage(error));
    },
  });

  const deleteMessage = (() => {
    if (!toDelete) return undefined;
    const { count } = toDelete;
    if (typeof count !== 'number') return t('adminCategories.deleteUnknown');
    return count === 0 ? t('adminCategories.deleteEmpty') : t('adminCategories.deleteWithProducts', { count });
  })();

  let list;
  if (categoriesQuery.isError) {
    list = (
      <ErrorState
        title={t('adminCategories.loadError')}
        error={categoriesQuery.error}
        onRetry={() => void categoriesQuery.refetch()}
        retrying={categoriesQuery.isFetching}
      />
    );
  } else if (!categoriesQuery.isPending && categories.length === 0) {
    list = (
      <EmptyState icon="tag" title={t('adminCategories.empty')} description={t('adminCategories.emptyText')} compact />
    );
  } else {
    list = (
      <Table
        caption={t('common.categories')}
        captionHidden
        minWidth={600}
        aria-busy={categoriesQuery.isPending || undefined}
      >
        <thead>
          <tr>
            <th scope="col">{t('admin.fieldName')}</th>
            <th scope="col">Slug</th>
            <th scope="col" className={tableCell.num}>
              {t('adminCategories.colProducts')}
            </th>
            <th scope="col">{t('adminCategories.colCreated')}</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">{t('admin.colActions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {categoriesQuery.isPending ? (
            <TableSkeletonRows columns={5} rows={4} />
          ) : (
            categories.map((category, index) => {
              const count = countFor(index);
              const isEditing = category.id === editingId;
              return (
                <tr key={category.id} className={isEditing ? styles.editingRow : undefined}>
                  <td>
                    <div className={styles.nameCell}>
                      <span className={styles.name}>
                        {localName(category)}
                        {isEditing ? (
                          <Badge tone="accent" className={styles.editingBadge}>
                            {t('adminCategories.editingBadge')}
                          </Badge>
                        ) : null}
                      </span>
                      {localDescription(category) ? (
                        <span className={styles.description}>{localDescription(category)}</span>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <span className={shared.mono}>{category.slug}</span>
                  </td>
                  <td className={tableCell.num}>
                    {count === undefined ? (
                      <Skeleton variant="text" width={24} />
                    ) : count === null ? (
                      <span className={tableCell.muted} title={t('adminCategories.countError')}>
                        —
                      </span>
                    ) : (
                      <Link
                        to={`/admin/products?category=${category.id}`}
                        aria-label={t('adminCategories.productsIn', {
                          products: t('common.productCount', { count }),
                          name: localName(category),
                        })}
                      >
                        {count}
                      </Link>
                    )}
                  </td>
                  <td className={tableCell.nowrap}>{formatDate(category.created_at)}</td>
                  <td className={tableCell.actions}>
                    <Button
                      variant="secondary"
                      size="sm"
                      data-edit-category={category.id}
                      iconLeft={<Icon name="edit" size={16} />}
                      aria-label={t('adminCategories.editNamed', { name: localName(category) })}
                      onClick={() => startEdit(category)}
                    >
                      {t('common.edit')}
                    </Button>
                    <IconButton
                      label={t('adminCategories.deleteNamed', { name: localName(category) })}
                      icon={<Icon name="trash" size={18} />}
                      size="sm"
                      onClick={() => setToDelete({ category, count })}
                      {...lock}
                    />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </Table>
    );
  }

  return (
    <>
      <PageHeader
        title={t('common.categories')}
        description={t('adminCategories.description')}
        breadcrumbs={[{ label: t('common.adminPanel'), to: '/admin' }, { label: t('common.categories') }]}
      />
      <div className={styles.layout}>
        <section className={styles.list} aria-labelledby="categories-list-title">
          <h2 id="categories-list-title" className="visually-hidden">
            {t('adminCategories.listTitle')}
          </h2>
          {categoriesQuery.isSuccess && categories.length > 0 ? (
            <p className={shared.summary}>
              {t('admin.total', { items: t('common.categoryCount', { count: categories.length }) })}
            </p>
          ) : null}
          {list}
        </section>
        <div className={styles.formColumn}>
          {editing ? (
            <CategoryForm
              key={`edit-${editing.id}`}
              category={editing}
              onSaved={onSaved}
              onCancel={stopEdit}
              nameRef={nameRef}
            />
          ) : (
            <CategoryForm key={`new-${createKey}`} onSaved={onSaved} nameRef={nameRef} />
          )}
        </div>
      </div>
      <ConfirmDialog
        open={toDelete !== null}
        tone="danger"
        title={toDelete ? t('adminCategories.deleteTitle', { name: localName(toDelete.category) }) : ''}
        message={deleteMessage}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.category)}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
