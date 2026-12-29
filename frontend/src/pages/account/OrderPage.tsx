import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError, catalogApi, errorMessage, ordersApi, type OrderItemRead, type ProductRead } from '../../api';
import { useI18n } from '../../i18n';
import { productUrl } from '../../lib/catalogUrl';
import { formatDateTime, formatMoney, formatOrderNumber } from '../../lib/format';
import { canCustomerCancel } from '../../lib/orderStatus';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { localProductName } from '../../lib/localized';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Icon,
  LinkButton,
  OrderStatusBadge,
  PageHeader,
  Price,
  ProductImage,
  Skeleton,
  Table,
  tableCell,
  useToast,
} from '../../ui';
import { OrderTimeline } from './components/OrderTimeline';
import { isJustPlaced } from './links';
import styles from './OrderPage.module.css';

function parseOrderId(raw: string | undefined): number | null {
  if (!raw || !/^\d{1,10}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
}

/** Current catalog data of the ordered products (for product links); missing/inactive ones -> undefined. */
function useOrderedProducts(items: OrderItemRead[] | undefined): Map<number, ProductRead> {
  const ids = [...new Set((items ?? []).map((i) => i.product_id).filter((id): id is number => id !== null))];
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: queryKeys.products.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => catalogApi.getProduct(id, signal),
      staleTime: 5 * 60 * 1000,
    })),
  });
  const map = new Map<number, ProductRead>();
  results.forEach((r, i) => {
    if (r.data) map.set(ids[i], r.data);
  });
  return map;
}

function NotFound({ id }: { id: number | null }) {
  const { t } = useI18n();
  return (
    <div className="container page">
      <PageHeader
        title={t('orders.notFoundTitle')}
        breadcrumbs={[
          { label: t('common.home'), to: '/' },
          { label: t('common.myOrders'), to: '/account/orders' },
          { label: t('orders.order') },
        ]}
      />
      <EmptyState
        icon="package"
        title={id === null ? t('orders.notFoundAny') : t('orders.notFoundId', { number: formatOrderNumber(id) })}
        description={t('orders.notFoundText')}
        action={<LinkButton to="/account/orders">{t('common.myOrders')}</LinkButton>}
      />
    </div>
  );
}

function OrderSkeleton() {
  const { t } = useI18n();
  return (
    <div className={styles.layout}>
      <span className="visually-hidden" role="status">
        {t('orders.loading')}
      </span>
      <div className={styles.main}>
        <Card padding="lg">
          <Skeleton height={56} />
        </Card>
        <Card padding="lg">
          <Skeleton lines={5} />
        </Card>
      </div>
      <Card padding="lg">
        <Skeleton lines={4} />
      </Card>
    </div>
  );
}

export default function OrderPage() {
  const { t } = useI18n();
  const { id: rawId } = useParams();
  const orderId = parseOrderId(rawId);
  const location = useLocation();
  const justPlaced = isJustPlaced(location.state);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const thanksRef = useRef<HTMLHeadingElement>(null);

  const {
    data: order,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: queryKeys.orders.detail(orderId ?? 0),
    queryFn: ({ signal }) => ordersApi.getOrder(orderId ?? 0, signal),
    enabled: orderId !== null,
  });
  const products = useOrderedProducts(order?.items);

  useDocumentTitle(orderId ? t('orders.orderTitle', { number: formatOrderNumber(orderId) }) : t('orders.order'));

  // Move focus to the thank-you message right after checkout (screen readers announce it).
  useEffect(() => {
    if (justPlaced && order) thanksRef.current?.focus();
  }, [justPlaced, order]);

  const cancel = useMutation({
    mutationFn: (id: number) => ordersApi.cancelOrder(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.orders.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all }); // stock returned
      toast.success(t('orders.cancelled', { number: formatOrderNumber(updated.id) }));
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      // 409: the status has changed meanwhile (e.g. paid by the admin) - show the fresh one.
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) void refetch();
    },
    onSettled: () => setConfirmCancel(false),
  });

  if (orderId === null) return <NotFound id={null} />;
  if (isError && error instanceof ApiError && error.status === 404) return <NotFound id={orderId} />;

  const number = formatOrderNumber(orderId);
  const title = t('orders.orderTitle', { number });
  const breadcrumbs = [
    { label: t('common.home'), to: '/' },
    { label: t('common.myOrders'), to: '/account/orders' },
    { label: title },
  ];

  if (isPending || isError) {
    return (
      <div className="container page">
        <PageHeader title={title} breadcrumbs={breadcrumbs} />
        {isPending ? (
          <OrderSkeleton />
        ) : (
          <ErrorState
            title={t('orders.loadError')}
            error={error}
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        )}
      </div>
    );
  }

  const itemsCount = order.items.reduce((acc, i) => acc + i.quantity, 0);
  const cancellable = canCustomerCancel(order.status);

  return (
    <div className="container page">
      <PageHeader
        title={title}
        breadcrumbs={breadcrumbs}
        description={t('orders.placedAt', { date: formatDateTime(order.created_at) })}
        actions={<OrderStatusBadge status={order.status} size="md" />}
      />

      {justPlaced ? (
        <section className={styles.thanks} aria-labelledby="order-thanks-title">
          <span className={styles.thanksIcon} aria-hidden="true">
            <Icon name="checkCircle" size={28} />
          </span>
          <div className={styles.thanksBody}>
            <h2 id="order-thanks-title" ref={thanksRef} tabIndex={-1} className={styles.thanksTitle}>
              {t('orders.thanksTitle')}
            </h2>
            <p>{t('orders.thanksText', { number, note: t('demo.orderPlacedNote') })}</p>
            <div className={styles.thanksActions}>
              <LinkButton to="/catalog" variant="secondary" size="sm">
                {t('cart.continueShopping')}
              </LinkButton>
              <LinkButton to="/account/orders" variant="ghost" size="sm">
                {t('orders.allOrders')}
              </LinkButton>
            </div>
          </div>
        </section>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.main}>
          <Card as="section" padding="lg" aria-labelledby="order-status-title">
            <div className={styles.sectionHead}>
              <h2 id="order-status-title" className={styles.sectionTitle}>
                {t('orders.status')}
              </h2>
            </div>
            <OrderTimeline order={order} />
            <p className={styles.statusNote}>
              {order.status === 'pending'
                ? t('orders.notePending')
                : order.status === 'cancelled'
                  ? t('orders.noteCancelled')
                  : t('orders.noteOther')}
            </p>
          </Card>

          <Card as="section" padding="none" aria-labelledby="order-items-title" className={styles.itemsCard}>
            <div className={styles.itemsHead}>
              <h2 id="order-items-title" className={styles.sectionTitle}>
                {t('orders.items')}
              </h2>
              <span className="muted text-sm">{t('common.productCount', { count: itemsCount })}</span>
            </div>
            <Table caption={t('orders.itemsCaption')} captionHidden minWidth={520}>
              <thead>
                <tr>
                  <th scope="col">{t('orders.colProduct')}</th>
                  <th scope="col" className={tableCell.num}>
                    {t('common.price')}
                  </th>
                  <th scope="col" className={tableCell.num}>
                    {t('orders.colQuantity')}
                  </th>
                  <th scope="col" className={tableCell.num}>
                    {t('orders.colSum')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item, index) => {
                  const product = item.product_id !== null ? products.get(item.product_id) : undefined;
                  return (
                    <tr key={`${item.product_id ?? 'deleted'}-${index}`}>
                      <th scope="row" className={styles.itemName}>
                        <span className={styles.itemCell}>
                          <span className={styles.itemThumb}>
                            <ProductImage
                              src={product?.image_url}
                              alt=""
                              categorySlug={product?.category?.slug}
                              size="sm"
                              rounded="sm"
                            />
                          </span>
                          <span>
                            {product ? (
                              <Link to={productUrl(product.slug)}>{localProductName(item)}</Link>
                            ) : (
                              <span>{localProductName(item)}</span>
                            )}
                            {item.product_id === null ? (
                              <span className={styles.itemNote}>{t('orders.itemDeleted')}</span>
                            ) : null}
                          </span>
                        </span>
                      </th>
                      <td className={tableCell.num}>{formatMoney(item.unit_price)}</td>
                      <td className={tableCell.num}>{item.quantity}</td>
                      <td className={tableCell.num}>
                        <Price value={item.subtotal} size="sm" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                {order.promo_code ? (
                  <>
                    <tr>
                      <th scope="row" colSpan={3} className={styles.totalLabel}>
                        {t('common.products')}
                      </th>
                      <td className={tableCell.num}>{formatMoney(order.subtotal)}</td>
                    </tr>
                    <tr className={styles.discountRow}>
                      <th scope="row" colSpan={3} className={styles.totalLabel}>
                        {t('cart.promoDiscount', { code: order.promo_code })}
                      </th>
                      <td className={tableCell.num}>−{formatMoney(order.discount_amount)}</td>
                    </tr>
                  </>
                ) : null}
                <tr>
                  <th scope="row" colSpan={3} className={styles.totalLabel}>
                    {t('common.total')}
                  </th>
                  <td className={tableCell.num}>
                    <Price value={order.total_amount} size="md" />
                  </td>
                </tr>
              </tfoot>
            </Table>
            <p className={styles.tableNote}>
              <Icon name="info" size={16} />
              <span>{t('orders.pricesNote')}</span>
            </p>
          </Card>
        </div>

        <aside className={styles.aside} aria-label={t('orders.details')}>
          <Card as="section" padding="lg" aria-labelledby="order-shipping-title" className={styles.sideCard}>
            <h2 id="order-shipping-title" className={styles.sectionTitle}>
              {t('orders.contacts')}
            </h2>
            <dl className={styles.details}>
              <div>
                <dt>{t('orders.address')}</dt>
                <dd className={styles.multiline}>{order.shipping_address}</dd>
              </div>
              <div>
                <dt>{t('orders.phone')}</dt>
                <dd>{order.contact_phone || <span className="muted">{t('orders.phoneNone')}</span>}</dd>
              </div>
              {order.comment ? (
                <div>
                  <dt>{t('orders.comment')}</dt>
                  <dd className={styles.multiline}>{order.comment}</dd>
                </div>
              ) : null}
              {order.updated_at !== order.created_at ? (
                <div>
                  <dt>{t('orders.updated')}</dt>
                  <dd>
                    <time dateTime={order.updated_at}>{formatDateTime(order.updated_at)}</time>
                  </dd>
                </div>
              ) : null}
            </dl>
          </Card>

          {cancellable ? (
            <Card padding="lg" className={styles.sideCard}>
              <p className={styles.sideNote}>{t('orders.cancelHint')}</p>
              <Button
                variant="secondary"
                fullWidth
                iconLeft={<Icon name="close" size={16} />}
                onClick={() => setConfirmCancel(true)}
              >
                {t('orders.cancel')}
              </Button>
            </Card>
          ) : null}

          <LinkButton to="/account/orders" variant="ghost" iconLeft={<Icon name="arrowLeft" size={16} />}>
            {t('orders.backToOrders')}
          </LinkButton>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title={t('orders.cancelTitle', { number })}
        message={t('orders.cancelText')}
        confirmLabel={t('orders.cancel')}
        cancelLabel={t('orders.keep')}
        tone="danger"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate(order.id)}
        onCancel={() => setConfirmCancel(false)}
      />
    </div>
  );
}
