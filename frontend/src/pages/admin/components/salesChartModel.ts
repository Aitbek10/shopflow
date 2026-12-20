/** Pure helpers of the admin sales charts (scales, ticks, labels). */
import type { DailySales } from '../../../api/types';
import { formatMoney, formatNumber, toNumber } from '../../../lib/format';

export interface ChartPoint {
  /** YYYY-MM-DD (UTC day). */
  date: string;
  value: number;
}

const dayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDayFormatter = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const compactFormatter = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });

function parseDay(date: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "2026-12-20" -> "20 дек." (axis labels). */
export function formatDay(date: string): string {
  const d = parseDay(date);
  return d ? dayFormatter.format(d) : date;
}

/** "2026-12-20" -> "вс, 20 декабря" (tooltips, tables). */
export function formatDayLong(date: string): string {
  const d = parseDay(date);
  return d ? longDayFormatter.format(d) : date;
}

/** Compact axis numbers: 125000 -> "125 тыс.". */
export function formatCompact(value: number): string {
  return compactFormatter.format(value);
}

/**
 * "Nice" axis: a rounded maximum >= max and `count` equal steps (1, 2, 2.5 or 5 x 10^n).
 * Integer data (order counts) never gets fractional steps.
 */
export function niceScale(max: number, count = 4, integer = false): { max: number; ticks: number[] } {
  if (!(max > 0)) return { max: count, ticks: Array.from({ length: count + 1 }, (_, i) => i) };
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const steps = integer ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  let step = power * (steps.find((s) => s * power >= rough) ?? 10);
  if (integer) step = Math.max(1, Math.ceil(step));
  const ticks = Array.from({ length: count + 1 }, (_, i) => Math.round(i * step * 1e6) / 1e6);
  return { max: ticks[ticks.length - 1], ticks };
}

/** Indexes of the x-axis labels: every day for a week, about `target` evenly spaced labels otherwise. */
export function labelIndexes(length: number, target = 6): number[] {
  if (length <= 0) return [];
  if (length <= 8) return Array.from({ length }, (_, i) => i);
  const step = Math.ceil((length - 1) / (target - 1));
  const result: number[] = [];
  for (let i = length - 1; i >= 0; i -= step) result.unshift(i);
  return result;
}

export function revenuePoints(days: DailySales[]): ChartPoint[] {
  return days.map((d) => ({ date: d.date, value: toNumber(d.revenue) }));
}

export function orderPoints(days: DailySales[]): ChartPoint[] {
  return days.map((d) => ({ date: d.date, value: d.orders }));
}

/** Text summary of a series for screen readers (role="img" label). */
export function describeSeries(
  title: string,
  points: ChartPoint[],
  format: (value: number) => string,
): string {
  if (points.length === 0) return `${title}: нет данных.`;
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const best = points.reduce((a, b) => (b.value > a.value ? b : a), points[0]);
  const period = `${formatDayLong(points[0].date)} — ${formatDayLong(points[points.length - 1].date)}`;
  if (best.value <= 0) return `${title} по дням, ${period}: за период нет данных.`;
  return `${title} по дням, ${period}. Всего: ${format(total)}. Максимум — ${format(best.value)}, ${formatDayLong(best.date)}.`;
}

export const formatRevenue = (value: number): string => formatMoney(value);
export const formatOrders = (value: number): string => formatNumber(value);
