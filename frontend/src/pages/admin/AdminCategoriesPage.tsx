import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import { catalogApi, errorMessage } from '../../api';
import type { CategoryRead } from '../../api/types';
import { formatCount, formatDate } from '../../lib/format';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useCategories } from '../../layout/useCategories';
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
import shared from './admin.module.css';
import styles from './AdminCategoriesPage.module.css';

function countParams(categoryId: number) {
  return { category_id: categoryId, include_inactive: true, limit: 1 } as const;
}

export default function AdminCategoriesPage() {
  useDocumentTitle('Категории — админ-панель');
  const toast = useToast();
  const queryClient = useQueryClient();
  const categoriesQuery = useCategories();
  const categories = categoriesQuery.data ?? [];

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
  const [toDelete, setToDelete] = useState<{ category: CategoryRead; count: number | null | undefined } | null>(
    null,
  );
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
      toast.success(`Категория «${saved.name}» добавлена`);
      setCreateKey((k) => k + 1);
    } else {
      toast.success(`Категория «${saved.name}» сохранена`);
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
      toast.success(`Категория «${category.name}» удалена`);
    },
    onError: (error) => {
      setToDelete(null);
      toast.error(errorMessage(error));
    },
  });

  const deleteMessage = (() => {
    if (!toDelete) return undefined;
    const { count } = toDelete;
    const products =
      typeof count === 'number'
        ? count === 0
          ? 'В этой категории нет товаров.'
          : `${formatCount(count)} из этой категории не удалятся, но останутся без категории и пропадут из фильтра по ней на витрине.`
        : 'Товары этой категории не удалятся, но останутся без категории и пропадут из фильтра по ней на витрине.';
    return `${products} Действие нельзя отменить.`;
  })();

  let list;
  if (categoriesQuery.isError) {
    list = (
      <ErrorState
        title="Не удалось загрузить категории"
        error={categoriesQuery.error}
        onRetry={() => void categoriesQuery.refetch()}
        retrying={categoriesQuery.isFetching}
      />
    );
  } else if (!categoriesQuery.isPending && categories.length === 0) {
    list = (
      <EmptyState
        icon="tag"
        title="Категорий пока нет"
        description="Добавьте первую категорию с помощью формы."
        compact
      />
    );
  } else {
    list = (
      <Table caption="Категории" captionHidden minWidth={600} aria-busy={categoriesQuery.isPending || undefined}>
        <thead>
          <tr>
            <th scope="col">Название</th>
            <th scope="col">Slug</th>
            <th scope="col" className={tableCell.num}>
              Товаров
            </th>
            <th scope="col">Создана</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">Действия</span>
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
                        {category.name}
                        {isEditing ? (
                          <Badge tone="accent" className={styles.editingBadge}>
                            Редактируется
                          </Badge>
                        ) : null}
                      </span>
                      {category.description ? (
                        <span className={styles.description}>{category.description}</span>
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
                      <span className={tableCell.muted} title="Не удалось посчитать">
                        —
                      </span>
                    ) : (
                      <Link
                        to={`/admin/products?category=${category.id}`}
                        aria-label={`${formatCount(count)} в категории «${category.name}»`}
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
                      aria-label={`Изменить категорию «${category.name}»`}
                      onClick={() => startEdit(category)}
                    >
                      Изменить
                    </Button>
                    <IconButton
                      label={`Удалить категорию «${category.name}»`}
                      icon={<Icon name="trash" size={18} />}
                      size="sm"
                      onClick={() => setToDelete({ category, count })}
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
        title="Категории"
        description="Категории группируют товары в каталоге и фильтрах витрины."
        breadcrumbs={[{ label: 'Админ-панель', to: '/admin' }, { label: 'Категории' }]}
      />
      <div className={styles.layout}>
        <section className={styles.list} aria-labelledby="categories-list-title">
          <h2 id="categories-list-title" className="visually-hidden">
            Список категорий
          </h2>
          {categoriesQuery.isSuccess && categories.length > 0 ? (
            <p className={shared.summary}>Всего: {formatCount(categories.length, ['категория', 'категории', 'категорий'])}</p>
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
        title={toDelete ? `Удалить категорию «${toDelete.category.name}»?` : 'Удалить категорию?'}
        message={deleteMessage}
        confirmLabel="Удалить"
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.category)}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
