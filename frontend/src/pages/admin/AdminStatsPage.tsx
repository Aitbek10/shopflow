import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { statsApi } from '../../api';
import { ORDER_STATUSES, STATS_PERIODS, type SalesStats, type StatsPeriod } from '../../api/types';
import { useI18n } from '../../i18n/admin';
import { formatMoney, formatNumber, toNumber } from '../../lib/format';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { localName } from '../../lib/localized';
import {
  EmptyState,
  ErrorState,
  Icon,
  LinkButton,
  OrderStatusBadge,
  PageHeader,
  Price,
  SegmentedControl,
  Skeleton,
  Table,
  tableCell,
  type IconName,
} from '../../ui';
import { SalesBarChart } from './components/SalesBarChart';
import { formatDayLong, formatOrders, formatRevenue, orderPoints, revenuePoints } from './components/salesChartModel';
import { useListParams } from './hooks/useListParams';
import styles from './AdminStatsPage.module.css';

function parsePeriod(value: string | null): StatsPeriod {
  const n = Number(value);
  return (STATS_PERIODS as readonly number[]).includes(n) ? (n as StatsPeriod) : 30;
}

interface KpiProps {
  label: string;
  value: string;
  icon: IconName;
  note?: string;
  tone?: 'default' | 'muted';
}

function Kpi({ label, value, icon, note, tone = 'default' }: KpiProps) {
  return (
    <div className={styles.kpi}>
      <span className={tone === 'muted' ? styles.kpiIconMuted : styles.kpiIcon} aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <dl className={styles.kpiBody}>
        <dt className={styles.kpiLabel}>{label}</dt>
        <dd className={styles.kpiValue}>{value}</dd>
        {note ? <dd className={styles.kpiNote}>{note}</dd> : null}
      </dl>
    </div>
  );
}

function StatsSkeleton() {
  const { t } = useI18n();
  return (
    <div className={styles.skeleton} aria-busy="true">
      <p role="status" className="visually-hidden">
        {t('adminStats.loading')}
      </p>
      <div className={styles.kpis}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={88} radius="var(--radius-md)" />
        ))}
      </div>
      <Skeleton height={300} radius="var(--radius-md)" />
      <Skeleton height={300} radius="var(--radius-md)" />
    </div>
  );
}

function StatusBreakdown({ stats }: { stats: SalesStats }) {
  const { t } = useI18n();
  const total = ORDER_STATUSES.reduce((sum, s) => sum + (stats.by_status[s] ?? 0), 0);
  const max = Math.max(1, ...ORDER_STATUSES.map((s) => stats.by_status[s] ?? 0));
  return (
    <ul className={styles.statusList}>
      {ORDER_STATUSES.map((status) => {
        const count = stats.by_status[status] ?? 0;
        const share = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <li key={status} className={styles.statusRow}>
            <span className={styles.statusLabel}>
              <OrderStatusBadge status={status} />
            </span>
            <span className={styles.statusTrack} aria-hidden="true">
              <span className={styles.statusFill} style={{ width: `${(count / max) * 100}%` }} />
            </span>
            <span className={styles.statusCount}>
              <span className="visually-hidden">{t(`orderStatus.${status}`)}: </span>
              {formatNumber(count)}
              <span className={styles.statusShare}> · {t('adminStats.share', { percent: share })}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function TopProducts({ stats }: { stats: SalesStats }) {
  const { t } = useI18n();
  if (stats.top_products.length === 0) {
    return (
      <EmptyState
        compact
        plain
        headingAs="h3"
        icon="box"
        title={t('adminStats.noSales')}
        description={t('adminStats.noSalesText')}
      />
    );
  }
  return (
    <Table caption={t('adminStats.topCaption')} captionHidden dense minWidth={420}>
      <thead>
        <tr>
          <th scope="col">{t('product.product')}</th>
          <th scope="col" className={tableCell.num}>
            {t('adminStats.colSold')}
          </th>
          <th scope="col" className={tableCell.num}>
            {t('adminStats.revenue')}
          </th>
        </tr>
      </thead>
      <tbody>
        {stats.top_products.map((product, index) => (
          <tr key={product.product_id ?? `deleted-${index}`}>
            <th scope="row" className={styles.topName}>
              <span className={styles.rank} aria-hidden="true">
                {index + 1}
              </span>
              {product.product_id !== null ? (
                <Link to={`/admin/products/${product.product_id}`}>{localName(product)}</Link>
              ) : (
                <span>
                  {localName(product)} <span className={tableCell.muted}>{t('adminStats.deletedProduct')}</span>
                </span>
              )}
            </th>
            <td className={tableCell.num}>{formatNumber(product.quantity)}</td>
            <td className={tableCell.num}>
              <Price value={product.revenue} size="sm" />
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export default function AdminStatsPage() {
  const { t } = useI18n();
  useDocumentTitle(t('admin.pageTitle', { section: t('adminStats.title') }));
  const { searchParams, update } = useListParams();
  const days = parsePeriod(searchParams.get('days'));

  const statsQuery = useQuery({
    queryKey: queryKeys.stats.sales(days),
    queryFn: ({ signal }) => statsApi.getSalesStats(days, signal),
    placeholderData: keepPreviousData,
  });
  const stats = statsQuery.data;
  const busy = statsQuery.isPlaceholderData;

  let content;
  if (statsQuery.isError && !stats) {
    content = (
      <ErrorState
        title={t('adminStats.loadError')}
        error={statsQuery.error}
        onRetry={() => void statsQuery.refetch()}
        retrying={statsQuery.isFetching}
      />
    );
  } else if (!stats) {
    content = <StatsSkeleton />;
  } else {
    const empty = stats.totals.orders === 0 && stats.totals.cancelled === 0;
    content = (
      <div className={styles.content} aria-busy={busy || undefined}>
        <p className={styles.period}>
          {t('adminStats.range', { from: formatDayLong(stats.from), to: formatDayLong(stats.to) })}
        </p>

        <h2 className="visually-hidden">{t('adminStats.figures')}</h2>
        <div className={styles.kpis}>
          <Kpi
            label={t('adminStats.revenue')}
            value={formatMoney(stats.totals.revenue)}
            icon="chart"
            note={t('adminStats.revenueNote')}
          />
          <Kpi
            label={t('adminStats.orders')}
            value={formatNumber(stats.totals.orders)}
            icon="package"
            note={t('adminStats.ordersNote')}
          />
          <Kpi
            label={t('adminStats.averageOrder')}
            value={toNumber(stats.totals.average_order) > 0 ? formatMoney(stats.totals.average_order) : '—'}
            icon="tag"
          />
          <Kpi
            label={t('adminStats.cancelled')}
            value={formatNumber(stats.totals.cancelled)}
            icon="close"
            tone="muted"
          />
        </div>

        {empty ? (
          <EmptyState
            icon="chart"
            title={t('adminStats.empty')}
            description={t('adminStats.emptyText')}
            action={
              days !== 90 ? (
                <LinkButton to="/admin/stats?days=90" variant="secondary">
                  {t('adminStats.showPeriod', { period: t('adminStats.days', { count: 90 }) })}
                </LinkButton>
              ) : undefined
            }
          />
        ) : (
          <>
            <section className={styles.panel} aria-labelledby="stats-revenue-title">
              <h2 id="stats-revenue-title" className={styles.panelTitle}>
                {t('adminStats.byDay', { title: t('adminStats.revenue') })}
              </h2>
              <SalesBarChart
                title={t('adminStats.revenue')}
                points={revenuePoints(stats.days)}
                format={formatRevenue}
                busy={busy}
              />
            </section>

            <section className={styles.panel} aria-labelledby="stats-orders-title">
              <h2 id="stats-orders-title" className={styles.panelTitle}>
                {t('adminStats.byDay', { title: t('adminStats.ordersSeries') })}
              </h2>
              <SalesBarChart
                title={t('adminStats.ordersSeries')}
                points={orderPoints(stats.days)}
                format={formatOrders}
                integer
                tone="info"
                height={180}
                busy={busy}
              />
            </section>

            <div className={styles.columns}>
              <section className={styles.panel} aria-labelledby="stats-status-title">
                <h2 id="stats-status-title" className={styles.panelTitle}>
                  {t('adminStats.byStatus')}
                </h2>
                <StatusBreakdown stats={stats} />
                <p className={styles.panelNote}>
                  {t('adminStats.statusTotal', {
                    orders: t('common.orderCount', {
                      count: ORDER_STATUSES.reduce((sum, s) => sum + (stats.by_status[s] ?? 0), 0),
                    }),
                  })}
                </p>
              </section>
              <section className={styles.panel} aria-labelledby="stats-top-title">
                <h2 id="stats-top-title" className={styles.panelTitle}>
                  {t('adminStats.top')}
                </h2>
                <TopProducts stats={stats} />
                <p className={styles.panelNote}>{t('adminStats.topNote')}</p>
              </section>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title={t('adminStats.title')}
        description={t('adminStats.description')}
        breadcrumbs={[{ label: t('common.adminPanel'), to: '/admin' }, { label: t('layout.adminStats') }]}
      />
      <div className={styles.toolbar}>
        <SegmentedControl
          label={t('adminStats.period')}
          options={STATS_PERIODS.map((n) => ({ value: String(n), label: t('adminStats.days', { count: n }) }))}
          value={String(days)}
          onChange={(value) => update({ days: value === '30' ? null : value }, { replace: true })}
        />
        {statsQuery.isFetching && stats ? (
          <span className={styles.refreshing} role="status">
            {t('adminStats.refreshing')}
          </span>
        ) : null}
      </div>
      {content}
    </>
  );
}
