import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { ordersApi, type OrderListParams, type OrderRead, type OrderStatus } from '../../api';
import { orderUrl } from '../../lib/catalogUrl';
import { formatCount, formatDateTime, formatOrderNumber } from '../../lib/format';
import { ORDER_STATUS_LABELS, ORDER_STATUS_OPTIONS, isOrderStatus } from '../../lib/orderStatus';
import { pageCount, pageToOffset, parsePage } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  LinkButton,
  OrderStatusBadge,
  PageHeader,
  Pagination,
  Price,
  SegmentedControl,
  Skeleton,
} from '../../ui';
import { AccountNav } from './components/AccountNav';
import styles from './OrdersPage.module.css';

const PAGE_SIZE = 10;
const ORDER_FORMS = ['заказ', 'заказа', 'заказов'] as const;
const BREADCRUMBS = [
  { label: 'Главная', to: '/' },
  { label: 'Мой профиль', to: '/account' },
  { label: 'Мои заказы' },
];

type StatusFilter = OrderStatus | 'all';

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Все' },
  ...ORDER_STATUS_OPTIONS,
];

function itemsCount(order: OrderRead): number {
  return order.items.reduce((acc, i) => acc + i.quantity, 0);
}

function OrderRow({ order }: { order: OrderRead }) {
  const titleId = `order-${order.id}-title`;
  const names = order.items.map((i) => i.product_name).join(', ');
  return (
    <li className={styles.orderItem}>
      <Card as="article" padding="md" interactive aria-labelledby={titleId}>
        <div className={styles.order}>
          <div className={styles.orderMain}>
            <h2 className={styles.orderTitle} id={titleId}>
              <Link to={orderUrl(order.id)} className={styles.orderLink}>
                Заказ {formatOrderNumber(order.id)}
              </Link>
            </h2>
            <p className={styles.orderMeta}>
              <time dateTime={order.created_at}>{formatDateTime(order.created_at)}</time>
              <span aria-hidden="true"> · </span>
              <span>{formatCount(itemsCount(order))}</span>
              {order.promo_code ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className={styles.promo}>промокод {order.promo_code}</span>
                </>
              ) : null}
            </p>
            <p className={styles.orderItems} title={names}>
              {names}
            </p>
          </div>
          <div className={styles.orderSide}>
            <OrderStatusBadge status={order.status} />
            <Price value={order.total_amount} size="md" />
          </div>
          <Icon name="chevronRight" size={20} className={styles.chevron} />
        </div>
      </Card>
    </li>
  );
}

function OrdersSkeleton() {
  return (
    <ul role="list" className={styles.list} aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <li key={i}>
          <Card padding="md">
            <div className={styles.skeleton}>
              <div className={styles.skeletonText}>
                <Skeleton variant="text" width="40%" />
                <Skeleton variant="text" width="60%" />
              </div>
              <Skeleton width={110} height={24} radius="var(--radius-full)" />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export default function OrdersPage() {
  useDocumentTitle('Мои заказы');
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status');
  const status: StatusFilter = isOrderStatus(rawStatus) ? rawStatus : 'all';
  const page = parsePage(searchParams.get('page'));

  const params: OrderListParams = {
    status: status === 'all' ? undefined : status,
    limit: PAGE_SIZE,
    offset: pageToOffset(page, PAGE_SIZE),
  };
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: queryKeys.orders.mine(params),
    queryFn: ({ signal }) => ordersApi.listMyOrders(params, signal),
    placeholderData: keepPreviousData,
  });

  const updateParams = (next: { status?: StatusFilter; page?: number }) => {
    const sp = new URLSearchParams(searchParams);
    if (next.status !== undefined) {
      if (next.status === 'all') sp.delete('status');
      else sp.set('status', next.status);
      sp.delete('page');
    }
    if (next.page !== undefined) {
      if (next.page > 1) sp.set('page', String(next.page));
      else sp.delete('page');
    }
    setSearchParams(sp);
  };

  const pages = data ? pageCount(data.total, PAGE_SIZE) : 1;

  let content;
  if (isPending) {
    content = (
      <>
        <span className="visually-hidden" role="status">
          Загружаем заказы…
        </span>
        <OrdersSkeleton />
      </>
    );
  } else if (isError) {
    content = (
      <ErrorState
        title="Не удалось загрузить заказы"
        error={error}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (data.items.length === 0) {
    if (page > 1 && data.total > 0) {
      content = (
        <EmptyState
          icon="package"
          title="На этой странице заказов нет"
          action={<Button onClick={() => updateParams({ page: 1 })}>К первой странице</Button>}
        />
      );
    } else if (status !== 'all') {
      content = (
        <EmptyState
          icon="filter"
          title={`Нет заказов со статусом «${ORDER_STATUS_LABELS[status]}»`}
          description="Попробуйте выбрать другой статус."
          action={
            <Button variant="secondary" onClick={() => updateParams({ status: 'all' })}>
              Показать все заказы
            </Button>
          }
        />
      );
    } else {
      content = (
        <EmptyState
          icon="package"
          title="Заказов пока нет"
          description="Добавьте товары в корзину и оформите демо-заказ — он появится здесь."
          action={<LinkButton to="/catalog">Перейти в каталог</LinkButton>}
        />
      );
    }
  } else {
    content = (
      <>
        <p className={styles.summary} role="status">
          Найдено: {formatCount(data.total, ORDER_FORMS)}
        </p>
        <ul
          role="list"
          className={styles.list}
          aria-busy={isPlaceholderData || undefined}
          data-stale={isPlaceholderData || undefined}
        >
          {data.items.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </ul>
        <Pagination
          page={Math.min(page, pages)}
          pageCount={pages}
          onPageChange={(p) => updateParams({ page: p })}
          label="Страницы заказов"
        />
      </>
    );
  }

  return (
    <div className="container page">
      <PageHeader
        title="Мои заказы"
        breadcrumbs={BREADCRUMBS}
        description="История ваших демо-заказов. Оплата не принимается, статусы меняет администратор демо-проекта."
      />
      <AccountNav />
      <div className={styles.filters}>
        <SegmentedControl
          label="Фильтр по статусу"
          options={FILTER_OPTIONS}
          value={status}
          onChange={(value) => updateParams({ status: value })}
          scrollable
        />
      </div>
      {content}
    </div>
  );
}
