import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { catalogApi, ordersApi, statsApi, usersApi } from '../../api';
import { ORDER_STATUSES, type AdminOrderListParams, type ProductListParams } from '../../api/types';
import { useI18n } from '../../i18n/admin';
import { formatDateTime, formatMoney, formatNumber, formatOrderNumber } from '../../lib/format';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useCategories } from '../../layout/useCategories';
import {
  Alert,
  EmptyState,
  ErrorState,
  Icon,
  LinkButton,
  OrderStatusBadge,
  PageHeader,
  Price,
  Skeleton,
  Table,
  tableCell,
} from '../../ui';
import { SalesBarChart } from './components/SalesBarChart';
import { formatRevenue, revenuePoints } from './components/salesChartModel';
import { StatCard } from './components/StatCard';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import styles from './AdminDashboardPage.module.css';

const ALL_PRODUCTS: ProductListParams = { include_inactive: true, limit: 1 };
const OUT_OF_STOCK: ProductListParams = { include_inactive: true, in_stock: false, limit: 1 };
/** Same params as the orders page uses for its email lookup (shared cache). */
const USERS_LOOKUP = { limit: 100, offset: 0 } as const;
const RECENT_ORDERS: AdminOrderListParams = { limit: 5 };
/** Same period as the default of the statistics page (shared cache). */
const SALES_DAYS = 30;

function totalOf(query: { data?: { total: number }; isError: boolean }): number | null | undefined {
  if (query.data) return query.data.total;
  return query.isError ? null : undefined;
}

export default function AdminDashboardPage() {
  const { t, rich } = useI18n();
  useDocumentTitle(t('common.adminPanel'));

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list(ALL_PRODUCTS),
    queryFn: ({ signal }) => catalogApi.listProducts(ALL_PRODUCTS, signal),
  });
  const outOfStockQuery = useQuery({
    queryKey: queryKeys.products.list(OUT_OF_STOCK),
    queryFn: ({ signal }) => catalogApi.listProducts(OUT_OF_STOCK, signal),
  });
  const categoriesQuery = useCategories();
  const usersQuery = useQuery({
    queryKey: queryKeys.users.list(USERS_LOOKUP),
    queryFn: ({ signal }) => usersApi.listUsers(USERS_LOOKUP, signal),
    staleTime: 60_000,
  });
  const recentQuery = useQuery({
    queryKey: queryKeys.orders.admin(RECENT_ORDERS),
    queryFn: ({ signal }) => ordersApi.listAllOrders(RECENT_ORDERS, signal),
  });
  const statusQueries = useQueries({
    queries: ORDER_STATUSES.map((status) => {
      const params: AdminOrderListParams = { status, limit: 1 };
      return {
        queryKey: queryKeys.orders.admin(params),
        queryFn: ({ signal }: { signal: AbortSignal }) => ordersApi.listAllOrders(params, signal),
      };
    }),
  });

  const salesQuery = useQuery({
    queryKey: queryKeys.stats.sales(SALES_DAYS),
    queryFn: ({ signal }) => statsApi.getSalesStats(SALES_DAYS, signal),
  });
  const sales = salesQuery.data;

  const outOfStock = totalOf(outOfStockQuery);
  const categoriesCount = categoriesQuery.data ? categoriesQuery.data.length : categoriesQuery.isError ? null : undefined;
  const usersById = new Map((usersQuery.data?.items ?? []).map((u) => [u.id, u]));
  const recent = recentQuery.data;
  const pending = totalOf(statusQueries[ORDER_STATUSES.indexOf('pending')]);

  let recentContent;
  if (recentQuery.isError) {
    recentContent = (
      <ErrorState
        compact
        headingAs="h3"
        title={t('orders.listError')}
        error={recentQuery.error}
        onRetry={() => void recentQuery.refetch()}
        retrying={recentQuery.isFetching}
      />
    );
  } else if (recent && recent.items.length === 0) {
    recentContent = (
      <EmptyState
        compact
        headingAs="h3"
        icon="package"
        title={t('orders.emptyTitle')}
        description={t('adminDashboard.noOrdersText')}
      />
    );
  } else {
    recentContent = (
      <Table caption={t('adminDashboard.recentOrders')} captionHidden dense minWidth={560}>
        <thead>
          <tr>
            <th scope="col">{t('orders.order')}</th>
            <th scope="col">{t('admin.colDate')}</th>
            <th scope="col">{t('admin.colCustomer')}</th>
            <th scope="col" className={tableCell.num}>
              {t('admin.colAmount')}
            </th>
            <th scope="col">{t('admin.colStatus')}</th>
          </tr>
        </thead>
        <tbody>
          {!recent ? (
            <TableSkeletonRows columns={5} rows={5} />
          ) : (
            recent.items.map((order) => (
              <tr key={order.id}>
                <th scope="row" className={tableCell.nowrap}>
                  <Link
                    to={`/admin/orders?open=${order.id}`}
                    aria-label={t('adminDashboard.openOrder', { number: formatOrderNumber(order.id) })}
                  >
                    {formatOrderNumber(order.id)}
                  </Link>
                </th>
                <td className={tableCell.nowrap}>{formatDateTime(order.created_at)}</td>
                <td className={styles.customer}>
                  {usersById.get(order.user_id)?.email ?? `ID ${order.user_id}`}
                </td>
                <td className={tableCell.num}>
                  <Price value={order.total_amount} size="sm" />
                </td>
                <td>
                  <OrderStatusBadge status={order.status} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    );
  }

  let salesContent;
  if (salesQuery.isError) {
    salesContent = (
      <ErrorState
        compact
        headingAs="h3"
        title={t('adminStats.loadError')}
        error={salesQuery.error}
        onRetry={() => void salesQuery.refetch()}
        retrying={salesQuery.isFetching}
      />
    );
  } else if (!sales) {
    salesContent = <Skeleton height={220} radius="var(--radius-md)" />;
  } else if (sales.totals.orders === 0 && sales.totals.cancelled === 0) {
    salesContent = (
      <EmptyState
        compact
        headingAs="h3"
        icon="chart"
        title={t('adminDashboard.noSales', { days: SALES_DAYS })}
        description={t('adminDashboard.noSalesText')}
      />
    );
  } else {
    salesContent = (
      <>
        <p className={styles.salesSummary}>
          {rich('adminDashboard.salesSummary', {
            revenue: <strong>{formatMoney(sales.totals.revenue)}</strong>,
            orders: t('common.orderCount', { count: sales.totals.orders }),
          })}
        </p>
        <SalesBarChart
          title={t('adminStats.revenue')}
          points={revenuePoints(sales.days)}
          format={formatRevenue}
          height={180}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('layout.adminOverview')}
        description={t('adminDashboard.description')}
        actions={
          <LinkButton to="/admin/products/new" iconLeft={<Icon name="plus" size={18} />}>
            {t('adminProducts.add')}
          </LinkButton>
        }
      />

      <Alert tone="info" className={styles.notice}>
        {t('adminDashboard.notice')}
      </Alert>

      <h2 className="visually-hidden">{t('adminDashboard.figures')}</h2>
      <ul className={styles.stats}>
        <li>
          <StatCard
            label={t('adminDashboard.products')}
            value={totalOf(productsQuery)}
            icon="box"
            to="/admin/products"
            note={t('adminDashboard.productsNote')}
          />
        </li>
        <li>
          <StatCard
            label={t('common.outOfStock')}
            value={outOfStock}
            icon="alert"
            to="/admin/products?stock=out"
            tone={outOfStock ? 'warning' : 'default'}
            note={t('adminDashboard.outOfStockNote')}
          />
        </li>
        <li>
          <StatCard
            label={t('adminDashboard.categories')}
            value={categoriesCount}
            icon="tag"
            to="/admin/categories"
          />
        </li>
        <li>
          <StatCard
            label={t('adminDashboard.orders')}
            value={totalOf(recentQuery)}
            icon="package"
            to="/admin/orders"
            note={
              typeof pending === 'number' && pending > 0
                ? t('adminDashboard.pendingNote', { number: formatNumber(pending) })
                : undefined
            }
          />
        </li>
        <li>
          <StatCard
            label={t('adminDashboard.users')}
            value={totalOf(usersQuery)}
            icon="users"
            to="/admin/users"
          />
        </li>
      </ul>

      <section className={styles.salesPanel} aria-labelledby="dashboard-sales-title">
        <div className={styles.panelHeader}>
          <h2 id="dashboard-sales-title" className={styles.panelTitle}>
            {t('adminDashboard.salesTitle', { days: SALES_DAYS })}
          </h2>
          <LinkButton to="/admin/stats" variant="ghost" size="sm" iconRight={<Icon name="arrowRight" size={16} />}>
            {t('adminDashboard.salesMore')}
          </LinkButton>
        </div>
        {salesContent}
      </section>

      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="dashboard-recent-title">
          <div className={styles.panelHeader}>
            <h2 id="dashboard-recent-title" className={styles.panelTitle}>
              {t('adminDashboard.recentOrders')}
            </h2>
            <LinkButton to="/admin/orders" variant="ghost" size="sm" iconRight={<Icon name="arrowRight" size={16} />}>
              {t('orders.allOrders')}
            </LinkButton>
          </div>
          {recentContent}
        </section>

        <section className={styles.panel} aria-labelledby="dashboard-status-title">
          <div className={styles.panelHeader}>
            <h2 id="dashboard-status-title" className={styles.panelTitle}>
              {t('adminStats.byStatus')}
            </h2>
          </div>
          <ul className={styles.statusList}>
            {ORDER_STATUSES.map((status, index) => {
              const count = totalOf(statusQueries[index]);
              const label = t(`orderStatus.${status}`);
              return (
                <li key={status}>
                  <Link
                    to={`/admin/orders?status=${status}`}
                    className={styles.statusLink}
                    aria-label={
                      typeof count === 'number'
                        ? `${label}: ${t('common.orderCount', { count })}`
                        : `${label}: ${count === null ? t('admin.noData') : t('admin.loading')}`
                    }
                  >
                    <OrderStatusBadge status={status} />
                    <span className={styles.statusCount} aria-hidden="true">
                      {count === undefined ? <Skeleton variant="text" width={24} /> : count === null ? '—' : formatNumber(count)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
