import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { catalogApi, errorMessage, reviewsApi } from '../../api';
import type { AdminReviewListParams, ProductListParams, ReviewAdminRead } from '../../api/types';
import { productUrl } from '../../lib/catalogUrl';
import { cn } from '../../lib/cn';
import { formatCount, formatDateTime, REVIEW_FORMS } from '../../lib/format';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormField,
  Icon,
  IconButton,
  PageHeader,
  Pagination,
  RatingStars,
  Select,
  Table,
  tableCell,
  useToast,
} from '../../ui';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import { parseId, useListParams } from './hooks/useListParams';
import shared from './admin.module.css';
import styles from './AdminReviewsPage.module.css';

export const ADMIN_REVIEWS_PAGE_SIZE = 20;
const COLUMNS = 6;
/** Texts longer than this get the "show all" toggle. */
const LONG_TEXT = 240;
/** Product names for the filter (the backend caps limit at 100). */
const PRODUCT_OPTIONS_PARAMS: ProductListParams = { include_inactive: true, sort: 'name', limit: 100 };

const RATING_OPTIONS = [5, 4, 3, 2, 1].map((r) => ({
  value: String(r),
  label: formatCount(r, ['звезда', 'звезды', 'звёзд']),
}));

function parseRating(value: string | null): number | null {
  return value && /^[1-5]$/.test(value) ? Number(value) : null;
}

/** Long texts are clamped to a few lines with a "show all" toggle. */
function ReviewText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const textId = useId();
  const long = text.length > LONG_TEXT;
  return (
    <>
      <p id={textId} className={cn(styles.text, long && !expanded && styles.clamped)}>
        {text}
      </p>
      {long ? (
        <button
          type="button"
          className={cn(shared.linkButton, styles.more)}
          aria-expanded={expanded}
          aria-controls={textId}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Свернуть' : 'Показать полностью'}
        </button>
      ) : null}
    </>
  );
}

export default function AdminReviewsPage() {
  useDocumentTitle('Отзывы — админ-панель');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { searchParams, page, update, setPage } = useListParams();

  const rating = parseRating(searchParams.get('rating'));
  const productId = parseId(searchParams.get('product'));
  const hasFilters = rating !== null || productId !== null;

  const params: AdminReviewListParams = {
    product_id: productId ?? undefined,
    rating: rating ?? undefined,
    limit: ADMIN_REVIEWS_PAGE_SIZE,
    offset: pageToOffset(page, ADMIN_REVIEWS_PAGE_SIZE),
  };
  const reviewsQuery = useQuery({
    queryKey: queryKeys.reviews.admin(params),
    queryFn: ({ signal }) => reviewsApi.listAllReviews(params, signal),
    placeholderData: keepPreviousData,
  });
  const data = reviewsQuery.data;

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list(PRODUCT_OPTIONS_PARAMS),
    queryFn: ({ signal }) => catalogApi.listProducts(PRODUCT_OPTIONS_PARAMS, signal),
    staleTime: 60_000,
  });
  const productOptions = (productsQuery.data?.items ?? []).map((p) => ({
    value: String(p.id),
    label: p.is_active ? p.name : `${p.name} (скрыт)`,
  }));
  if (productId !== null && !productOptions.some((o) => o.value === String(productId))) {
    const fromList = data?.items.find((r) => r.product_id === productId);
    productOptions.unshift({ value: String(productId), label: fromList?.product_name ?? `Товар ID ${productId}` });
  }

  const [toDelete, setToDelete] = useState<ReviewAdminRead | null>(null);
  const remove = useMutation({
    mutationFn: (review: ReviewAdminRead) => reviewsApi.deleteReview(review.id),
    onSuccess: (_data, review) => {
      setToDelete(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      toast.success(`Отзыв о «${review.product_name}» удалён`);
      if (data && data.items.length === 1 && page > 1) setPage(page - 1);
    },
    onError: (error) => {
      setToDelete(null);
      toast.error(errorMessage(error));
    },
  });

  const resetFilters = () => update({ rating: null, product: null });

  let content;
  if (reviewsQuery.isError && !data) {
    content = (
      <ErrorState
        title="Не удалось загрузить отзывы"
        error={reviewsQuery.error}
        onRetry={() => void reviewsQuery.refetch()}
        retrying={reviewsQuery.isFetching}
      />
    );
  } else if (data && data.items.length === 0) {
    content =
      data.total > 0 ? (
        <EmptyState
          icon="star"
          title="На этой странице ничего нет"
          description="Похоже, список изменился. Вернитесь на первую страницу."
          action={<Button onClick={() => setPage(1)}>На первую страницу</Button>}
        />
      ) : hasFilters ? (
        <EmptyState
          icon="search"
          title="Ничего не найдено"
          description="Попробуйте изменить или сбросить фильтры."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Сбросить фильтры
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon="star"
          title="Отзывов пока нет"
          description="Отзывы появятся, когда посетители оценят товары на витрине."
        />
      );
  } else {
    content = (
      <Table
        caption="Отзывы"
        captionHidden
        minWidth={900}
        aria-busy={reviewsQuery.isFetching || undefined}
        className={reviewsQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col">Товар</th>
            <th scope="col">Оценка</th>
            <th scope="col">Отзыв</th>
            <th scope="col">Автор</th>
            <th scope="col">Дата</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">Действия</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {!data ? (
            <TableSkeletonRows columns={COLUMNS} />
          ) : (
            data.items.map((review) => {
              const edited = review.updated_at !== review.created_at;
              return (
                <tr key={review.id}>
                  <td className={styles.productCell}>
                    <Link to={`/admin/products/${review.product_id}`} className={shared.nameLink}>
                      {review.product_name}
                    </Link>
                    <Link
                      to={productUrl(review.product_slug)}
                      className={styles.storefrontLink}
                      aria-label={`«${review.product_name}» на витрине`}
                    >
                      На витрине
                      <Icon name="externalLink" size={14} />
                    </Link>
                  </td>
                  <td className={tableCell.nowrap}>
                    <span className={styles.rating}>
                      <RatingStars value={review.rating} size={14} label={`Оценка ${review.rating} из 5`} />
                      <span aria-hidden="true">{review.rating}</span>
                    </span>
                  </td>
                  <td className={styles.textCell}>
                    {review.text ? (
                      <ReviewText text={review.text} />
                    ) : (
                      <span className={tableCell.muted}>Без текста</span>
                    )}
                  </td>
                  <td className={styles.authorCell}>
                    <span className={styles.authorName}>{review.author_name}</span>
                    <span className={shared.mono}>{review.author_email}</span>
                    {review.verified_purchase ? (
                      <span className={styles.verified}>
                        <Badge tone="success">
                          <Icon name="checkCircle" size={12} />
                          Покупал(а) товар
                        </Badge>
                      </span>
                    ) : null}
                  </td>
                  <td className={tableCell.nowrap}>
                    {formatDateTime(review.created_at)}
                    {edited ? (
                      <span className={styles.edited} title={`Изменён ${formatDateTime(review.updated_at)}`}>
                        изменён
                      </span>
                    ) : null}
                  </td>
                  <td className={tableCell.actions}>
                    <IconButton
                      label={`Удалить отзыв ${review.author_email} о «${review.product_name}»`}
                      icon={<Icon name="trash" size={18} />}
                      size="sm"
                      onClick={() => setToDelete(review)}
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
        title="Отзывы"
        description="Модерация отзывов, которые посетители оставили на демо-витрине."
        breadcrumbs={[{ label: 'Админ-панель', to: '/admin' }, { label: 'Отзывы' }]}
      />

      <form className={shared.toolbar} aria-label="Фильтры отзывов" onSubmit={(e) => e.preventDefault()}>
        <FormField label="Оценка" className={shared.toolbarItem}>
          <Select
            value={rating === null ? '' : String(rating)}
            placeholder="Все оценки"
            options={RATING_OPTIONS}
            onChange={(e) => update({ rating: e.target.value })}
          />
        </FormField>
        <FormField
          label="Товар"
          className={shared.toolbarGrow}
          hint={productsQuery.isError ? 'Не удалось загрузить список товаров.' : undefined}
        >
          <Select
            value={productId === null ? '' : String(productId)}
            placeholder="Все товары"
            options={productOptions}
            onChange={(e) => update({ product: e.target.value })}
          />
        </FormField>
      </form>

      <div className={shared.summary}>
        <p role="status">
          {data
            ? `Найдено: ${formatCount(data.total, REVIEW_FORMS)}`
            : reviewsQuery.isPending
              ? 'Загрузка отзывов…'
              : ''}
        </p>
        {hasFilters ? (
          <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={16} />} onClick={resetFilters}>
            Сбросить фильтры
          </Button>
        ) : null}
      </div>

      {content}

      {data && data.total > ADMIN_REVIEWS_PAGE_SIZE ? (
        <div className={shared.footer}>
          <Pagination
            page={page}
            pageCount={pageCount(data.total, ADMIN_REVIEWS_PAGE_SIZE)}
            onPageChange={setPage}
            label="Страницы списка отзывов"
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        tone="danger"
        title="Удалить отзыв?"
        message={
          toDelete
            ? `Отзыв ${toDelete.author_email} о «${toDelete.product_name}» (оценка ${toDelete.rating} из 5) будет удалён без возможности восстановления, а рейтинг товара пересчитан.`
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
