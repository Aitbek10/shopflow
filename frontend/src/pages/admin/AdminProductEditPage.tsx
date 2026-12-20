import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { catalogApi, errorMessage, isApiError } from '../../api';
import type { ProductRead } from '../../api/types';
import { productUrl } from '../../lib/catalogUrl';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useCategories } from '../../layout/useCategories';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Icon,
  LinkButton,
  PageHeader,
  Skeleton,
  useToast,
} from '../../ui';
import { ProductForm } from './components/ProductForm';
import { parseId } from './hooks/useListParams';
import styles from './AdminProductEditPage.module.css';

const LIST_PATH = '/admin/products';

function FormSkeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true">
      <p role="status" className="visually-hidden">
        Загрузка товара…
      </p>
      <div className={styles.skeletonMain}>
        <Skeleton height={320} radius="var(--radius-md)" />
        <Skeleton height={180} radius="var(--radius-md)" />
      </div>
      <Skeleton height={300} radius="var(--radius-md)" />
    </div>
  );
}

export default function AdminProductEditPage() {
  const { id: idParam } = useParams();
  const isNew = idParam === undefined;
  const productId = isNew ? null : parseId(idParam);
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const productQuery = useQuery({
    queryKey: queryKeys.products.detail(productId ?? 0),
    queryFn: ({ signal }) => catalogApi.getProduct(productId ?? 0, signal),
    enabled: productId !== null,
  });
  const product = productQuery.data;

  useDocumentTitle(
    isNew ? 'Новый товар — админ-панель' : product ? `${product.name} — админ-панель` : 'Товар — админ-панель',
  );

  const onSaved = (saved: ProductRead, mode: 'create' | 'update') => {
    queryClient.setQueryData(queryKeys.products.detail(saved.id), saved);
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    toast.success(mode === 'create' ? `Товар «${saved.name}» создан` : `Изменения в «${saved.name}» сохранены`);
    navigate(LIST_PATH);
  };

  const onImageChanged = (saved: ProductRead) => {
    queryClient.setQueryData(queryKeys.products.detail(saved.id), saved);
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
  };

  const remove = useMutation({
    mutationFn: (id: number) => catalogApi.deleteProduct(id),
    onSuccess: (_data, id) => {
      setConfirmDelete(false);
      queryClient.removeQueries({ queryKey: queryKeys.products.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      toast.success(product ? `Товар «${product.name}» удалён` : 'Товар удалён');
      navigate(LIST_PATH);
    },
    onError: (error) => {
      setConfirmDelete(false);
      toast.error(errorMessage(error));
    },
  });

  const breadcrumbs = [
    { label: 'Админ-панель', to: '/admin' },
    { label: 'Товары', to: LIST_PATH },
    { label: isNew ? 'Новый товар' : (product?.name ?? 'Товар') },
  ];

  if (isNew) {
    return (
      <>
        <PageHeader
          title="Новый товар"
          description="Товары демо-проекта вымышленные: не используйте реальные бренды и модели."
          breadcrumbs={breadcrumbs}
        />
        <ProductForm
          categories={categories.data ?? []}
          categoriesError={categories.isError}
          onSaved={onSaved}
          cancelTo={LIST_PATH}
        />
      </>
    );
  }

  const notFound =
    productId === null || (productQuery.isError && isApiError(productQuery.error) && productQuery.error.status === 404);

  if (notFound) {
    return (
      <>
        <PageHeader title="Товар не найден" breadcrumbs={breadcrumbs} />
        <EmptyState
          icon="box"
          title="Такого товара нет"
          description="Возможно, он был удалён или ссылка неверна."
          action={<LinkButton to={LIST_PATH}>К списку товаров</LinkButton>}
        />
      </>
    );
  }

  if (productQuery.isError) {
    return (
      <>
        <PageHeader title="Товар" breadcrumbs={breadcrumbs} />
        <ErrorState
          title="Не удалось загрузить товар"
          error={productQuery.error}
          onRetry={() => void productQuery.refetch()}
          retrying={productQuery.isFetching}
        />
      </>
    );
  }

  if (!product || categories.isPending) {
    return (
      <>
        <PageHeader title="Товар" breadcrumbs={breadcrumbs} />
        <FormSkeleton />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Редактирование товара"
        description={product.name}
        breadcrumbs={breadcrumbs}
        actions={
          <>
            <LinkButton
              to={productUrl(product.slug)}
              variant="ghost"
              size="sm"
              iconLeft={<Icon name="externalLink" size={16} />}
            >
              На витрине
            </LinkButton>
            <Button
              variant="danger"
              size="sm"
              iconLeft={<Icon name="trash" size={16} />}
              onClick={() => setConfirmDelete(true)}
            >
              Удалить
            </Button>
          </>
        }
      />
      <ProductForm
        product={product}
        categories={categories.data ?? []}
        categoriesError={categories.isError}
        onSaved={onSaved}
        cancelTo={LIST_PATH}
        onImageChanged={onImageChanged}
      />
      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title="Удалить товар?"
        message={`«${product.name}» будет удалён без возможности восстановления и исчезнет из корзин. В оформленных заказах сохранятся его название и цена. Чтобы временно убрать товар с витрины, лучше снимите отметку «Показывать на витрине».`}
        confirmLabel="Удалить"
        loading={remove.isPending}
        onConfirm={() => remove.mutate(product.id)}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
