import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { catalogApi, errorMessage, isApiError } from '../../api';
import type { ProductRead } from '../../api/types';
import { translate, useI18n } from '../../i18n/admin';
import { productUrl } from '../../lib/catalogUrl';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useCategories } from '../../layout/useCategories';
import { localName } from '../../lib/localized';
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
import { useAdminReadOnly } from './hooks/useAdminReadOnly';
import { parseId } from './hooks/useListParams';
import styles from './AdminProductEditPage.module.css';

const LIST_PATH = '/admin/products';

function FormSkeleton() {
  const { t } = useI18n();
  return (
    <div className={styles.skeleton} aria-busy="true">
      <p role="status" className="visually-hidden">
        {t('adminProducts.loadingOne')}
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
  const { t } = useI18n();
  const { id: idParam } = useParams();
  const isNew = idParam === undefined;
  const productId = isNew ? null : parseId(idParam);
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { lock } = useAdminReadOnly();

  const productQuery = useQuery({
    queryKey: queryKeys.products.detail(productId ?? 0),
    queryFn: ({ signal }) => catalogApi.getProduct(productId ?? 0, signal),
    enabled: productId !== null,
  });
  const product = productQuery.data;

  // "Новый товар" / the product name / "Товар" while it loads: the title and the last breadcrumb.
  const section = isNew ? t('adminProducts.newTitle') : product ? localName(product) : t('product.product');
  useDocumentTitle(t('admin.pageTitle', { section }));

  const onSaved = (saved: ProductRead, mode: 'create' | 'update') => {
    queryClient.setQueryData(queryKeys.products.detail(saved.id), saved);
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    toast.success(
      translate(mode === 'create' ? 'adminProducts.created' : 'adminProducts.saved', { name: localName(saved) }),
    );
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
      toast.success(
        product
          ? translate('adminProducts.deleted', { name: localName(product) })
          : translate('adminProducts.deletedUnnamed'),
      );
      navigate(LIST_PATH);
    },
    onError: (error) => {
      setConfirmDelete(false);
      toast.error(errorMessage(error));
    },
  });

  const breadcrumbs = [
    { label: t('common.adminPanel'), to: '/admin' },
    { label: t('common.products'), to: LIST_PATH },
    { label: section },
  ];

  if (isNew) {
    return (
      <>
        <PageHeader
          title={t('adminProducts.newTitle')}
          description={t('adminProducts.newText')}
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
        <PageHeader title={t('product.notFoundTitle')} breadcrumbs={breadcrumbs} />
        <EmptyState
          icon="box"
          title={t('adminProducts.missing')}
          description={t('adminProducts.missingText')}
          action={<LinkButton to={LIST_PATH}>{t('adminProducts.toList')}</LinkButton>}
        />
      </>
    );
  }

  if (productQuery.isError) {
    return (
      <>
        <PageHeader title={t('product.product')} breadcrumbs={breadcrumbs} />
        <ErrorState
          title={t('product.loadError')}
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
        <PageHeader title={t('product.product')} breadcrumbs={breadcrumbs} />
        <FormSkeleton />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('adminProducts.editTitle')}
        description={localName(product)}
        breadcrumbs={breadcrumbs}
        actions={
          <>
            <LinkButton
              to={productUrl(product.slug)}
              variant="ghost"
              size="sm"
              iconLeft={<Icon name="externalLink" size={16} />}
            >
              {t('admin.onStorefront')}
            </LinkButton>
            <Button
              variant="danger"
              size="sm"
              iconLeft={<Icon name="trash" size={16} />}
              onClick={() => setConfirmDelete(true)}
              {...lock}
            >
              {t('common.delete')}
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
        title={t('adminProducts.deleteTitle')}
        message={t('adminProducts.deleteText', { name: localName(product) })}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onConfirm={() => remove.mutate(product.id)}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
