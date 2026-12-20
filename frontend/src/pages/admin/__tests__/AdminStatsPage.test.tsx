import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminStatsPage from '../AdminStatsPage';
import { describeSeries, labelIndexes, niceScale } from '../components/salesChartModel';
import { makeSalesStats } from './adminFixtures';

function render(route = '/admin/stats') {
  return renderWithProviders(<AdminStatsPage />, { route, path: '/admin/stats', auth: 'admin' });
}

describe('salesChartModel', () => {
  it('builds nice axis scales', () => {
    expect(niceScale(0)).toEqual({ max: 4, ticks: [0, 1, 2, 3, 4] });
    expect(niceScale(9300)).toEqual({ max: 10000, ticks: [0, 2500, 5000, 7500, 10000] });
    expect(niceScale(3, 4, true)).toEqual({ max: 4, ticks: [0, 1, 2, 3, 4] });
    expect(niceScale(7, 4, true).ticks.every(Number.isInteger)).toBe(true);
  });

  it('labels every day of a week and about six days of longer periods, always the last one', () => {
    expect(labelIndexes(7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const month = labelIndexes(30);
    expect(month.length).toBeLessThanOrEqual(6);
    expect(month.at(-1)).toBe(29);
  });

  it('summarises a series for screen readers', () => {
    const text = describeSeries(
      'Выручка',
      [
        { date: '2026-12-19', value: 100 },
        { date: '2026-12-20', value: 300 },
      ],
      (v) => `${v} ₽`,
    );
    expect(text).toMatch(/^Выручка по дням, .+ 19 декабря — .+ 20 декабря\. Всего: 400 ₽\. Максимум — 300 ₽, .+ 20 декабря\.$/);
    expect(describeSeries('Заказы', [{ date: '2026-12-20', value: 0 }], String)).toMatch(/нет данных/);
  });
});

describe('AdminStatsPage', () => {
  it('shows KPIs, accessible charts, the status breakdown and the top products', async () => {
    const api = mockFetch([{ path: '/stats/sales', body: makeSalesStats(30) }]);
    render();
    expect(screen.getByRole('heading', { level: 1, name: 'Статистика продаж' })).toBeInTheDocument();
    expect(await screen.findByText('Выручка', { selector: 'dt' })).toBeInTheDocument();
    expect(api.callsTo('GET', '/stats/sales')[0].query.get('days')).toBe('30');
    expect(screen.getByRole('radio', { name: '30 дней' })).toHaveAttribute('aria-checked', 'true');

    // 30 days: 10 days x 2 orders + 10 days x 1 order = 30 orders, revenue 150 000.
    expect(screen.getByText('Заказов', { selector: 'dt' }).nextElementSibling).toHaveTextContent('30');
    expect(screen.getByText('Выручка', { selector: 'dt' }).nextElementSibling).toHaveTextContent(/150\s000\s₽/);
    expect(screen.getByText('Средний чек', { selector: 'dt' }).nextElementSibling).toHaveTextContent(/5\s000\s₽/);
    expect(screen.getByText('Отменено', { selector: 'dt' }).nextElementSibling).toHaveTextContent('1');

    const revenueChart = screen.getByRole('img', { name: /^Выручка по дням/ });
    expect(revenueChart.getAttribute('aria-label')).toMatch(/Всего: 150\s000\s₽/);
    expect(screen.getByRole('img', { name: /^Заказы по дням/ })).toBeInTheDocument();

    const statusSection = screen.getByRole('region', { name: 'Заказы по статусам' });
    const paid = within(statusSection).getAllByRole('listitem')[1];
    expect(paid).toHaveTextContent(/Оплачен.*Оплачен: 2 · 6 %/);
    expect(statusSection).toHaveTextContent('Всего за период: 31 заказ.');

    const top = screen.getByRole('table', { name: 'Топ-5 товаров по выручке' });
    expect(within(top).getByRole('link', { name: 'Ноутбук Aero 14' })).toHaveAttribute('href', '/admin/products/5');
    expect(within(top).getByText('(удалён)')).toBeInTheDocument();
  });

  it('moves between days with the keyboard and shows the value', async () => {
    mockFetch([{ path: '/stats/sales', body: makeSalesStats(7) }]);
    render('/admin/stats?days=7');
    const chart = await screen.findByRole('group', { name: 'Выручка: график по дням' });
    chart.focus();
    // Focus starts on the last day (20 Dec: index 6 -> 2 orders -> 10 000 ₽).
    expect(await screen.findByText(/20 декабря: 10\s000\s₽/)).toBeInTheDocument();
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(await screen.findByText(/19 декабря: 0\s₽/)).toBeInTheDocument();
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(await screen.findByText(/14 декабря: 10\s000\s₽/)).toBeInTheDocument();
    fireEvent.keyDown(chart, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText(/14 декабря: 10\s000\s₽/)).not.toBeInTheDocument());
  });

  it('offers the data as a table', async () => {
    mockFetch([{ path: '/stats/sales', body: makeSalesStats(7) }]);
    const { user } = render('/admin/stats?days=7');
    const revenue = await screen.findByRole('region', { name: 'Выручка по дням' });
    const toggle = within(revenue).getByRole('button', { name: 'Показать таблицей' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    const table = within(revenue).getByRole('table', { name: 'Выручка по дням' });
    expect(within(table).getAllByRole('row')).toHaveLength(8);
    expect(within(revenue).getByRole('button', { name: 'Скрыть таблицу' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('switches the period and keeps it in the URL', async () => {
    const api = mockFetch([
      { path: '/stats/sales', body: (req) => makeSalesStats(Number(req.query.get('days'))) },
    ]);
    const { user } = render();
    await screen.findByRole('img', { name: /^Выручка по дням/ });
    await user.click(screen.getByRole('radio', { name: '7 дней' }));
    await waitFor(() => expect(api.callsTo('GET', '/stats/sales').at(-1)?.query.get('days')).toBe('7'));
    expect(screen.getByTestId('location')).toHaveTextContent('days=7');
    expect(screen.getByRole('radio', { name: '7 дней' })).toHaveAttribute('aria-checked', 'true');
  });

  it('shows an empty state when there are no orders', async () => {
    const empty = makeSalesStats(30);
    const days = empty.days.map((d) => ({ ...d, orders: 0, revenue: '0.00' }));
    mockFetch([
      {
        path: '/stats/sales',
        body: {
          ...empty,
          days,
          totals: { orders: 0, revenue: '0.00', average_order: '0.00', cancelled: 0 },
          by_status: { pending: 0, paid: 0, shipped: 0, delivered: 0, cancelled: 0 },
          top_products: [],
        },
      },
    ]);
    render();
    expect(await screen.findByRole('heading', { name: 'За этот период заказов нет' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Показать 90 дней' })).toHaveAttribute('href', '/admin/stats?days=90');
    expect(screen.queryByRole('img', { name: /^Выручка по дням/ })).not.toBeInTheDocument();
  });

  it('falls back to 30 days for an unknown period and shows errors', async () => {
    const api = mockFetch([{ path: '/stats/sales', status: 500, body: { detail: 'Internal Server Error' } }]);
    render('/admin/stats?days=365');
    expect(await screen.findByRole('heading', { name: 'Не удалось загрузить статистику' })).toBeInTheDocument();
    expect(api.callsTo('GET', '/stats/sales')[0].query.get('days')).toBe('30');
  });
});
