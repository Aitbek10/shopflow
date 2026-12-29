import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { catalogApi, errorMessage, reviewsApi } from '../../api';
import type { AdminReviewListParams, ProductListParams, ReviewAdminRead } from '../../api/types';
import { translate, useI18n } from '../../i18n/admin';
import { productUrl } from '../../lib/catalogUrl';
import { cn } from '../../lib/cn';
import { formatDateTime } from '../../lib/format';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { systemText } from '../../lib/systemText';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { localName, localProductName } from '../../lib/localized';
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
import { useAdminReadOnly } from './hooks/useAdminReadOnly';
import { parseId, useListParams } from './hooks/useListParams';
import shared from './admin.module.css';
import styles from './AdminReviewsPage.module.css';

export const ADMIN_REVIEWS_PAGE_SIZE = 20;
const COLUMNS = 6;
/** Texts longer than this get the "show all" toggle. */
const LONG_TEXT = 240;
/** Product names for the filter (the backend caps limit at 100). */
const PRODUCT_OPTIONS_PARAMS: ProductListParams = { include_inactive: true, sort: 'name', limit: 100 };

const RATINGS = [5, 4, 3, 2, 1] as const;

function parseRating(value: string | null): number | null {
  return value && /^[1-5]$/.test(value) ? Number(value) : null;
}

/** Long texts are clamped to a few lines with a "show all" toggle. */
function ReviewText({ text }: { text: string }) {
  const { t } = useI18n();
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
          {expanded ? t('adminReviews.collapse') : t('adminReviews.expand')}
        </button>
      ) : null}
    </>
  );
}

export default function AdminReviewsPage() {
  const { t } = useI18n();
  useDocumentTitle(t('admin.pageTitle', { section: t('reviews.title') }));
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
    label: p.is_active ? localName(p) : t('adminReviews.hiddenProduct', { name: localName(p) }),
  }));
  if (productId !== null && !productOptions.some((o) => o.value === String(productId))) {
    const fromList = data?.items.find((r) => r.product_id === productId);
    productOptions.unshift({
      value: String(productId),
      label: fromList ? localProductName(fromList) : t('adminReviews.unknownProduct', { id: productId }),
    });
  }

  const [toDelete, setToDelete] = useState<ReviewAdminRead | null>(null);
  const { lock } = useAdminReadOnly();
  const remove = useMutation({
    mutationFn: (review: ReviewAdminRead) => reviewsApi.deleteReview(review.id),
    onSuccess: (_data, review) => {
      setToDelete(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      toast.success(translate('adminReviews.deleted', { name: localProductName(review) }));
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
        title={t('reviews.loadError')}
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
          title={t('admin.emptyPage')}
          description={t('admin.emptyPageText')}
          action={<Button onClick={() => setPage(1)}>{t('admin.toFirstPage')}</Button>}
        />
      ) : hasFilters ? (
        <EmptyState
          icon="search"
          title={t('catalog.nothingFound')}
          description={t('adminReviews.nothingFoundText')}
          action={
            <Button variant="secondary" onClick={resetFilters}>
              {t('catalog.resetFilters')}
            </Button>
          }
        />
      ) : (
        <EmptyState icon="star" title={t('adminReviews.empty')} description={t('adminReviews.emptyText')} />
      );
  } else {
    content = (
      <Table
        caption={t('reviews.title')}
        captionHidden
        minWidth={900}
        aria-busy={reviewsQuery.isFetching || undefined}
        className={reviewsQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col">{t('product.product')}</th>
            <th scope="col">{t('reviews.rating')}</th>
            <th scope="col">{t('adminReviews.colReview')}</th>
            <th scope="col">{t('adminReviews.colAuthor')}</th>
            <th scope="col">{t('admin.colDate')}</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">{t('admin.colActions')}</span>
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
                      {localProductName(review)}
                    </Link>
                    <Link
                      to={productUrl(review.product_slug)}
                      className={styles.storefrontLink}
                      aria-label={t('adminReviews.productInStore', { name: localProductName(review) })}
                    >
                      {t('admin.onStorefront')}
                      <Icon name="externalLink" size={14} />
                    </Link>
                  </td>
                  <td className={tableCell.nowrap}>
                    <span className={styles.rating}>
                      <RatingStars
                        value={review.rating}
                        size={14}
                        label={t('ui.ratingLabel', { rating: review.rating })}
                      />
                      <span aria-hidden="true">{review.rating}</span>
                    </span>
                  </td>
                  <td className={styles.textCell}>
                    {review.text ? (
                      <ReviewText text={review.text} />
                    ) : (
                      <span className={tableCell.muted}>{t('adminReviews.noText')}</span>
                    )}
                  </td>
                  <td className={styles.authorCell}>
                    <span className={styles.authorName}>{systemText(review.author_name)}</span>
                    <span className={shared.mono}>{review.author_email}</span>
                    {review.verified_purchase ? (
                      <span className={styles.verified}>
                        <Badge tone="success">
                          <Icon name="checkCircle" size={12} />
                          {t('adminReviews.verified')}
                        </Badge>
                      </span>
                    ) : null}
                  </td>
                  <td className={tableCell.nowrap}>
                    {formatDateTime(review.created_at)}
                    {edited ? (
                      <span
                        className={styles.edited}
                        title={t('adminReviews.editedAt', { date: formatDateTime(review.updated_at) })}
                      >
                        {t('adminReviews.edited')}
                      </span>
                    ) : null}
                  </td>
                  <td className={tableCell.actions}>
                    <IconButton
                      label={t('adminReviews.deleteNamed', {
                        author: review.author_email,
                        name: localProductName(review),
                      })}
                      icon={<Icon name="trash" size={18} />}
                      size="sm"
                      onClick={() => setToDelete(review)}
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
        title={t('reviews.title')}
        description={t('adminReviews.description')}
        breadcrumbs={[{ label: t('common.adminPanel'), to: '/admin' }, { label: t('reviews.title') }]}
      />

      <form className={shared.toolbar} aria-label={t('adminReviews.filters')} onSubmit={(e) => e.preventDefault()}>
        <FormField label={t('reviews.rating')} className={shared.toolbarItem}>
          <Select
            value={rating === null ? '' : String(rating)}
            placeholder={t('adminReviews.allRatings')}
            options={RATINGS.map((r) => ({ value: String(r), label: t('adminReviews.stars', { count: r }) }))}
            onChange={(e) => update({ rating: e.target.value })}
          />
        </FormField>
        <FormField
          label={t('product.product')}
          className={shared.toolbarGrow}
          hint={productsQuery.isError ? t('adminReviews.productsError') : undefined}
        >
          <Select
            value={productId === null ? '' : String(productId)}
            placeholder={t('common.allProducts')}
            options={productOptions}
            onChange={(e) => update({ product: e.target.value })}
          />
        </FormField>
      </form>

      <div className={shared.summary}>
        <p role="status">
          {data
            ? t('admin.found', { items: t('common.reviewCount', { count: data.total }) })
            : reviewsQuery.isPending
              ? t('adminReviews.loading')
              : ''}
        </p>
        {hasFilters ? (
          <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={16} />} onClick={resetFilters}>
            {t('catalog.resetFilters')}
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
            label={t('adminReviews.pages')}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        tone="danger"
        title={t('reviews.deleteTitle')}
        message={
          toDelete
            ? t('adminReviews.deleteText', {
                author: toDelete.author_email,
                name: localProductName(toDelete),
                rating: toDelete.rating,
              })
            : undefined
        }
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
