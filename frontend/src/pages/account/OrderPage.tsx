import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError, catalogApi, errorMessage, ordersApi, type OrderItemRead, type ProductRead } from '../../api';
import { productUrl } from '../../lib/catalogUrl';
import { DEMO_ORDER_PLACED_NOTE } from '../../lib/demo';
import { formatCount, formatDateTime, formatMoney, formatOrderNumber } from '../../lib/format';
import { canCustomerCancel } from '../../lib/orderStatus';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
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

const ORDERS_CRUMB = { label: 'Мои заказы', to: '/account/orders' };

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

function NotFound({ id }: { id: string | undefined }) {
  return (
    <div className="container page">
      <PageHeader title="Заказ не найден" breadcrumbs={[{ label: 'Главная', to: '/' }, ORDERS_CRUMB, { label: 'Заказ' }]} />
      <EmptyState
        icon="package"
        title={id ? `Заказа № ${id} нет среди ваших заказов` : 'Такого заказа нет'}
        description="Возможно, ссылка устарела или заказ оформлен с другого аккаунта."
        action={<LinkButton to="/account/orders">Мои заказы</LinkButton>}
      />
    </div>
  );
}

function OrderSkeleton() {
  return (
    <div className={styles.layout}>
      <span className="visually-hidden" role="status">
        Загружаем заказ…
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
  const { id: rawId } = useParams();
  const orderId = parseOrderId(rawId);
  const location = useLocation();
  const justPlaced = isJustPlaced(location.state);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const thanksRef = useRef<HTMLHeadingElement>(null);

  const { data: order, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.orders.detail(orderId ?? 0),
    queryFn: ({ signal }) => ordersApi.getOrder(orderId ?? 0, signal),
    enabled: orderId !== null,
  });
  const products = useOrderedProducts(order?.items);

  useDocumentTitle(orderId ? `Заказ ${formatOrderNumber(orderId)}` : 'Заказ');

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
      toast.success(`Заказ ${formatOrderNumber(updated.id)} отменён`);
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      // 409: the status has changed meanwhile (e.g. paid by the admin) - show the fresh one.
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) void refetch();
    },
    onSettled: () => setConfirmCancel(false),
  });

  if (orderId === null) return <NotFound id={undefined} />;
  if (isError && error instanceof ApiError && error.status === 404) return <NotFound id={String(orderId)} />;

  const number = formatOrderNumber(orderId);
  const breadcrumbs = [{ label: 'Главная', to: '/' }, ORDERS_CRUMB, { label: `Заказ ${number}` }];

  if (isPending || isError) {
    return (
      <div className="container page">
        <PageHeader title={`Заказ ${number}`} breadcrumbs={breadcrumbs} />
        {isPending ? (
          <OrderSkeleton />
        ) : (
          <ErrorState
            title="Не удалось загрузить заказ"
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
        title={`Заказ ${number}`}
        breadcrumbs={breadcrumbs}
        description={`Оформлен ${formatDateTime(order.created_at)} · демо-заказ`}
        actions={<OrderStatusBadge status={order.status} size="md" />}
      />

      {justPlaced ? (
        <section className={styles.thanks} aria-labelledby="order-thanks-title">
          <span className={styles.thanksIcon} aria-hidden="true">
            <Icon name="checkCircle" size={28} />
          </span>
          <div className={styles.thanksBody}>
            <h2 id="order-thanks-title" ref={thanksRef} tabIndex={-1} className={styles.thanksTitle}>
              Спасибо за заказ!
            </h2>
            <p>
              Демо-заказ {number} оформлен. {DEMO_ORDER_PLACED_NOTE}
            </p>
            <div className={styles.thanksActions}>
              <LinkButton to="/catalog" variant="secondary" size="sm">
                Продолжить покупки
              </LinkButton>
              <LinkButton to="/account/orders" variant="ghost" size="sm">
                Все заказы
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
                Статус заказа
              </h2>
            </div>
            <OrderTimeline order={order} />
            <p className={styles.statusNote}>
              {order.status === 'pending'
                ? 'Оплачивать демо-заказ не нужно: статусы меняет администратор демо-проекта, а неоплаченные заказы через некоторое время отменяются автоматически.'
                : order.status === 'cancelled'
                  ? 'Заказ отменён, товары вернулись в наличие.'
                  : 'Статусы демо-заказа меняет администратор демо-проекта; реальной доставки нет.'}
            </p>
          </Card>

          <Card as="section" padding="none" aria-labelledby="order-items-title" className={styles.itemsCard}>
            <div className={styles.itemsHead}>
              <h2 id="order-items-title" className={styles.sectionTitle}>
                Состав заказа
              </h2>
              <span className="muted text-sm">{formatCount(itemsCount)}</span>
            </div>
            <Table caption="Товары в заказе" captionHidden minWidth={520}>
              <thead>
                <tr>
                  <th scope="col">Товар</th>
                  <th scope="col" className={tableCell.num}>
                    Цена
                  </th>
                  <th scope="col" className={tableCell.num}>
                    Кол-во
                  </th>
                  <th scope="col" className={tableCell.num}>
                    Сумма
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
                              <Link to={productUrl(product.slug)}>{item.product_name}</Link>
                            ) : (
                              <span>{item.product_name}</span>
                            )}
                            {item.product_id === null ? (
                              <span className={styles.itemNote}>товар удалён из каталога</span>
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
                        Товары
                      </th>
                      <td className={tableCell.num}>{formatMoney(order.subtotal)}</td>
                    </tr>
                    <tr className={styles.discountRow}>
                      <th scope="row" colSpan={3} className={styles.totalLabel}>
                        Скидка по промокоду {order.promo_code}
                      </th>
                      <td className={tableCell.num}>−{formatMoney(order.discount_amount)}</td>
                    </tr>
                  </>
                ) : null}
                <tr>
                  <th scope="row" colSpan={3} className={styles.totalLabel}>
                    Итого
                  </th>
                  <td className={tableCell.num}>
                    <Price value={order.total_amount} size="md" />
                  </td>
                </tr>
              </tfoot>
            </Table>
            <p className={styles.tableNote}>
              <Icon name="info" size={16} />
              <span>Цены зафиксированы на момент оформления. Оплата не списывается — это демо-заказ.</span>
            </p>
          </Card>
        </div>

        <aside className={styles.aside} aria-label="Детали заказа">
          <Card as="section" padding="lg" aria-labelledby="order-shipping-title" className={styles.sideCard}>
            <h2 id="order-shipping-title" className={styles.sectionTitle}>
              Адрес и контакты
            </h2>
            <dl className={styles.details}>
              <div>
                <dt>Адрес</dt>
                <dd className={styles.multiline}>{order.shipping_address}</dd>
              </div>
              <div>
                <dt>Телефон</dt>
                <dd>{order.contact_phone || <span className="muted">не указан</span>}</dd>
              </div>
              {order.comment ? (
                <div>
                  <dt>Комментарий</dt>
                  <dd className={styles.multiline}>{order.comment}</dd>
                </div>
              ) : null}
              {order.updated_at !== order.created_at ? (
                <div>
                  <dt>Обновлён</dt>
                  <dd>
                    <time dateTime={order.updated_at}>{formatDateTime(order.updated_at)}</time>
                  </dd>
                </div>
              ) : null}
            </dl>
          </Card>

          {cancellable ? (
            <Card padding="lg" className={styles.sideCard}>
              <p className={styles.sideNote}>Пока заказ не оплачен, его можно отменить.</p>
              <Button
                variant="secondary"
                fullWidth
                iconLeft={<Icon name="close" size={16} />}
                onClick={() => setConfirmCancel(true)}
              >
                Отменить заказ
              </Button>
            </Card>
          ) : null}

          <LinkButton to="/account/orders" variant="ghost" iconLeft={<Icon name="arrowLeft" size={16} />}>
            Ко всем заказам
          </LinkButton>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title={`Отменить заказ ${number}?`}
        message="Заказ получит статус «Отменён», товары вернутся в наличие. Это действие нельзя отменить."
        confirmLabel="Отменить заказ"
        cancelLabel="Не отменять"
        tone="danger"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate(order.id)}
        onCancel={() => setConfirmCancel(false)}
      />
    </div>
  );
}
