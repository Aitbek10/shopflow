import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { statsApi } from '../../api';
import { ORDER_STATUSES, STATS_PERIODS, type SalesStats, type StatsPeriod } from '../../api/types';
import { formatCount, formatMoney, formatNumber, toNumber } from '../../lib/format';
import { ORDER_STATUS_LABELS } from '../../lib/orderStatus';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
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

const ORDER_FORMS = ['заказ', 'заказа', 'заказов'] as const;
const PERIOD_OPTIONS = STATS_PERIODS.map((days) => ({ value: String(days), label: `${days} дней` }));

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
  return (
    <div className={styles.skeleton} aria-busy="true">
      <p role="status" className="visually-hidden">
        Загрузка статистики…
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
              <span className="visually-hidden">{ORDER_STATUS_LABELS[status]}: </span>
              {formatNumber(count)}
              <span className={styles.statusShare}> · {share} %</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function TopProducts({ stats }: { stats: SalesStats }) {
  if (stats.top_products.length === 0) {
    return (
      <EmptyState
        compact
        plain
        headingAs="h3"
        icon="box"
        title="Продаж пока нет"
        description="Товары появятся здесь, когда демо-заказы будут оплачены."
      />
    );
  }
  return (
    <Table caption="Топ-5 товаров по выручке" captionHidden dense minWidth={420}>
      <thead>
        <tr>
          <th scope="col">Товар</th>
          <th scope="col" className={tableCell.num}>
            Продано, шт.
          </th>
          <th scope="col" className={tableCell.num}>
            Выручка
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
                <Link to={`/admin/products/${product.product_id}`}>{product.name}</Link>
              ) : (
                <span>
                  {product.name} <span className={tableCell.muted}>(удалён)</span>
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
  useDocumentTitle('Статистика продаж — админ-панель');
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
        title="Не удалось загрузить статистику"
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
          {formatDayLong(stats.from)} — {formatDayLong(stats.to)} (дни по UTC, сегодня включительно)
        </p>

        <h2 className="visually-hidden">Показатели за период</h2>
        <div className={styles.kpis}>
          <Kpi
            label="Выручка"
            value={formatMoney(stats.totals.revenue)}
            icon="chart"
            note="оплаченные заказы, со скидками"
          />
          <Kpi label="Заказов" value={formatNumber(stats.totals.orders)} icon="package" note="без отменённых" />
          <Kpi
            label="Средний чек"
            value={toNumber(stats.totals.average_order) > 0 ? formatMoney(stats.totals.average_order) : '—'}
            icon="tag"
          />
          <Kpi label="Отменено" value={formatNumber(stats.totals.cancelled)} icon="close" tone="muted" />
        </div>

        {empty ? (
          <EmptyState
            icon="chart"
            title="За этот период заказов нет"
            description="Оформите демо-заказ на витрине или выберите другой период — графики появятся здесь."
            action={
              days !== 90 ? (
                <LinkButton to="/admin/stats?days=90" variant="secondary">
                  Показать 90 дней
                </LinkButton>
              ) : undefined
            }
          />
        ) : (
          <>
            <section className={styles.panel} aria-labelledby="stats-revenue-title">
              <h2 id="stats-revenue-title" className={styles.panelTitle}>
                Выручка по дням
              </h2>
              <SalesBarChart title="Выручка" points={revenuePoints(stats.days)} format={formatRevenue} busy={busy} />
            </section>

            <section className={styles.panel} aria-labelledby="stats-orders-title">
              <h2 id="stats-orders-title" className={styles.panelTitle}>
                Заказы по дням
              </h2>
              <SalesBarChart
                title="Заказы"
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
                  Заказы по статусам
                </h2>
                <StatusBreakdown stats={stats} />
                <p className={styles.panelNote}>
                  Всего за период:{' '}
                  {formatCount(
                    ORDER_STATUSES.reduce((sum, s) => sum + (stats.by_status[s] ?? 0), 0),
                    ORDER_FORMS,
                  )}
                  .
                </p>
              </section>
              <section className={styles.panel} aria-labelledby="stats-top-title">
                <h2 id="stats-top-title" className={styles.panelTitle}>
                  Топ-5 товаров
                </h2>
                <TopProducts stats={stats} />
                <p className={styles.panelNote}>Выручка по ценам товаров, до скидок по промокодам.</p>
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
        title="Статистика продаж"
        description="Демо-данные: выручка считается по демо-заказам, реальных платежей нет."
        breadcrumbs={[{ label: 'Админ-панель', to: '/admin' }, { label: 'Статистика' }]}
      />
      <div className={styles.toolbar}>
        <SegmentedControl
          label="Период"
          options={PERIOD_OPTIONS}
          value={String(days)}
          onChange={(value) => update({ days: value === '30' ? null : value }, { replace: true })}
        />
        {statsQuery.isFetching && stats ? (
          <span className={styles.refreshing} role="status">
            Обновляем…
          </span>
        ) : null}
      </div>
      {content}
    </>
  );
}
