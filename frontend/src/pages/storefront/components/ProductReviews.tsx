import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, errorMessage, reviewsApi } from '../../../api';
import type { ProductRead, ProductReviews as ProductReviewsData, ReviewRead } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { productUrl } from '../../../lib/catalogUrl';
import { formatCount, formatDate, formatRating, REVIEW_FORMS } from '../../../lib/format';
import { loginPath } from '../../../lib/navigation';
import { pageCount, pageToOffset, parsePage } from '../../../lib/pagination';
import { queryKeys } from '../../../lib/queryKeys';
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorState,
  Icon,
  Pagination,
  RatingStars,
  Skeleton,
  useToast,
} from '../../../ui';
import { ReviewForm, type ReviewFormValues } from './ReviewForm';
import styles from './ProductReviews.module.css';

export const REVIEWS_PAGE_SIZE = 5;
/** URL param of the reviews page (kept apart from the product slug). */
export const REVIEWS_PAGE_PARAM = 'reviews_page';
export const REVIEWS_ANCHOR = 'reviews';

const STARS_DESC = [5, 4, 3, 2, 1];

function RatingSummaryBlock({ data }: { data: ProductReviewsData }) {
  const { average, count, distribution } = data.summary;
  return (
    <div className={styles.summary}>
      {average !== null && count > 0 ? (
        <div className={styles.average}>
          <span className={styles.averageValue}>{formatRating(average)}</span>
          <div className={styles.averageMeta}>
            <RatingStars value={average} size={20} />
            <span className="muted text-sm">{formatCount(count, REVIEW_FORMS)}</span>
          </div>
        </div>
      ) : (
        <p className={styles.noRating}>Оценок пока нет</p>
      )}
      <ul role="list" className={styles.bars} aria-label="Распределение оценок">
        {STARS_DESC.map((star) => {
          const n = distribution[String(star)] ?? 0;
          const percent = count > 0 ? Math.round((n / count) * 100) : 0;
          return (
            <li key={star} className={styles.barRow}>
              <span className={styles.barStar} aria-hidden="true">
                {star}
                <Icon name="star" size={12} fill="currentColor" />
              </span>
              <span className={styles.barTrack} aria-hidden="true">
                <span className={styles.barFill} style={{ width: `${percent}%` }} />
              </span>
              <span className={styles.barCount} aria-hidden="true">
                {n}
              </span>
              <span className="visually-hidden">
                {star} из 5: {formatCount(n, REVIEW_FORMS)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReviewItem({ review }: { review: ReviewRead }) {
  const edited = review.updated_at !== review.created_at;
  return (
    <li className={styles.review}>
      <div className={styles.reviewHead}>
        <span className={styles.author}>{review.author_name}</span>
        {review.is_own ? (
          <Badge tone="accent" size="sm">
            Ваш отзыв
          </Badge>
        ) : null}
        {review.verified_purchase ? (
          <Badge tone="success" size="sm">
            <Icon name="checkCircle" size={12} />
            Покупал(а) этот товар
          </Badge>
        ) : null}
      </div>
      <div className={styles.reviewMeta}>
        <RatingStars value={review.rating} size={14} />
        <time dateTime={review.created_at} className="muted text-sm">
          {formatDate(review.created_at)}
        </time>
        {edited ? <span className="muted text-sm">· изменён</span> : null}
      </div>
      {review.text ? <p className={styles.reviewText}>{review.text}</p> : null}
    </li>
  );
}

export interface ProductReviewsProps {
  product: ProductRead;
}

/** Reviews of a product: rating summary, paginated list and the current user's review form. */
export function ProductReviews({ product }: ProductReviewsProps) {
  const headingId = useId();
  const { isAuthenticated, status } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get(REVIEWS_PAGE_PARAM));
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const params = { limit: REVIEWS_PAGE_SIZE, offset: pageToOffset(page, REVIEWS_PAGE_SIZE) };
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: queryKeys.reviews.product(product.id, params),
    queryFn: ({ signal }) => reviewsApi.listProductReviews(product.id, params, signal),
    placeholderData: keepPreviousData,
  });

  const afterChange = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.productAll(product.id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.admin() });
    // rating_avg / reviews_count of the product changed.
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
  };

  const save = useMutation({
    mutationFn: ({ values, reviewId }: { values: ReviewFormValues; reviewId: number | null }) =>
      reviewId === null
        ? reviewsApi.createReview(product.id, values)
        : reviewsApi.updateReview(reviewId, values),
    onSuccess: (_review, { reviewId }) => {
      afterChange();
      setEditing(false);
      toast.success(reviewId === null ? 'Спасибо! Отзыв опубликован' : 'Отзыв обновлён');
    },
    onError: (e) => {
      // 409 duplicate (written in another tab) or 404/403: show the fresh state.
      if (e instanceof ApiError && [403, 404, 409].includes(e.status)) afterChange();
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => reviewsApi.deleteReview(id),
    onSuccess: () => {
      afterChange();
      setConfirmDelete(false);
      setEditing(false);
      save.reset();
      toast.success('Отзыв удалён');
    },
    onError: (e) => {
      setConfirmDelete(false);
      toast.error(errorMessage(e));
      if (e instanceof ApiError && e.status === 404) afterChange();
    },
  });

  const goToPage = (next: number) => {
    setSearchParams(
      (prev) => {
        const sp = new URLSearchParams(prev);
        if (next > 1) sp.set(REVIEWS_PAGE_PARAM, String(next));
        else sp.delete(REVIEWS_PAGE_PARAM);
        return sp;
      },
      { replace: true, preventScrollReset: true },
    );
    listRef.current?.focus();
  };

  const myReview = data?.my_review ?? null;
  const next = productUrl(product.slug);

  let mine;
  if (status === 'loading') {
    mine = null;
  } else if (!isAuthenticated) {
    mine = (
      <p className={styles.loginHint}>
        <Icon name="login" size={18} />
        <span>
          <Link to={loginPath(next)}>Войдите</Link>, чтобы оценить товар и оставить отзыв.
        </span>
      </p>
    );
  } else if (!data) {
    mine = null;
  } else if (myReview && !editing) {
    mine = (
      <div className={styles.mine}>
        <h3 className={styles.mineTitle}>Ваш отзыв</h3>
        <div className={styles.reviewMeta}>
          <RatingStars value={myReview.rating} size={16} />
          <time dateTime={myReview.updated_at} className="muted text-sm">
            {formatDate(myReview.updated_at)}
          </time>
        </div>
        {myReview.text ? <p className={styles.reviewText}>{myReview.text}</p> : null}
        <div className={styles.formActions}>
          <Button
            variant="secondary"
            size="sm"
            iconLeft={<Icon name="edit" size={16} />}
            onClick={() => {
              save.reset();
              setEditing(true);
            }}
          >
            Изменить
          </Button>
          <Button variant="ghost" size="sm" iconLeft={<Icon name="trash" size={16} />} onClick={() => setConfirmDelete(true)}>
            Удалить
          </Button>
        </div>
      </div>
    );
  } else if (myReview || product.is_active) {
    mine = (
      <div className={styles.mine}>
        <h3 className={styles.mineTitle}>{myReview ? 'Изменить отзыв' : 'Ваша оценка'}</h3>
        <ReviewForm
          key={myReview?.id ?? 'new'}
          initial={myReview}
          submitting={save.isPending}
          error={save.error}
          onSubmit={(values) => save.mutate({ values, reviewId: myReview?.id ?? null })}
          onCancel={myReview ? () => setEditing(false) : undefined}
        />
      </div>
    );
  }

  let list;
  if (isPending) {
    list = (
      <div>
        <p role="status" className="visually-hidden">
          Загружаем отзывы…
        </p>
        <div aria-hidden="true" className={styles.skeleton}>
          <Skeleton lines={3} />
          <Skeleton lines={3} />
        </div>
      </div>
    );
  } else if (isError) {
    list = (
      <ErrorState
        compact
        headingAs="h3"
        title="Не удалось загрузить отзывы"
        error={error}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (data.total === 0) {
    list = <p className="muted">Отзывов пока нет. {product.is_active ? 'Будьте первым!' : ''}</p>;
  } else {
    list = (
      <>
        <ul role="list" className={styles.list} aria-busy={isPlaceholderData || undefined}>
          {data.items.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
        </ul>
        <Pagination
          page={page}
          pageCount={pageCount(data.total, REVIEWS_PAGE_SIZE)}
          onPageChange={goToPage}
          label="Страницы отзывов"
        />
      </>
    );
  }

  return (
    <section id={REVIEWS_ANCHOR} className={styles.section} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h2 id={headingId} className={styles.title}>
          Отзывы{data && data.summary.count > 0 ? <span className={styles.titleCount}> {data.summary.count}</span> : null}
        </h2>
        <p className={styles.note}>
          <Icon name="info" size={16} />
          <span>Отзывы пишут посетители демо-проекта — товары вымышленные, проверять их на практике не нужно.</span>
        </p>
      </div>
      <div className={styles.layout}>
        <aside className={styles.side}>
          {data ? <RatingSummaryBlock data={data} /> : isPending ? <Skeleton height={160} /> : null}
          {mine}
        </aside>
        <div ref={listRef} tabIndex={-1} className={styles.main} aria-label="Список отзывов">
          {list}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        title="Удалить отзыв?"
        message="Отзыв и оценка будут удалены. Это действие нельзя отменить."
        confirmLabel="Удалить"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => myReview && remove.mutate(myReview.id)}
        onCancel={() => setConfirmDelete(false)}
      />
    </section>
  );
}
