import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useI18n } from '../../../i18n/admin';
import { cn } from '../../../lib/cn';
import { Button, Icon, Table, tableCell } from '../../../ui';
import {
  describeSeries,
  formatCompact,
  formatDay,
  formatDayLong,
  labelIndexes,
  niceScale,
  type ChartPoint,
} from './salesChartModel';
import styles from './SalesBarChart.module.css';

export interface SalesBarChartProps {
  /** Short translated name of the measure, e.g. "Revenue" (summary, tooltip, table header). */
  title: string;
  points: ChartPoint[];
  /** Full value format for tooltips and the table ("12 990 ₽"). */
  format: (value: number) => string;
  /** Whole numbers only (order counts): no fractional axis ticks. */
  integer?: boolean;
  /** Bar colour: accent (default) or info. */
  tone?: 'accent' | 'info';
  /** Chart height in px. */
  height?: number;
  /** Dims the chart while a new period loads (the old picture stays). */
  busy?: boolean;
}

const MARGIN = { top: 12, right: 24, bottom: 28, left: 56 };
const FALLBACK_WIDTH = 640;

/** Width of an element, tracked with ResizeObserver (a fixed fallback where it is missing, e.g. tests). */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setWidth(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Bar with rounded top corners, anchored to the baseline. */
function barPath(x: number, y: number, w: number, base: number): string {
  const h = base - y;
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

/**
 * Hand-written SVG bar chart of a daily series. Accessible: the SVG is role="img" with a text
 * summary; the chart area is focusable and the arrow keys (Home / End) move between days, with
 * the value shown in a tooltip and announced; the full data is one click away as a table.
 */
export function SalesBarChart({
  title,
  points,
  format,
  integer = false,
  tone = 'accent',
  height = 220,
  busy = false,
}: SalesBarChartProps) {
  const { t } = useI18n();
  const [containerRef, width] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();
  const hintId = useId();

  const plotW = Math.max(40, width - MARGIN.left - MARGIN.right);
  const plotH = Math.max(40, height - MARGIN.top - MARGIN.bottom);
  const base = MARGIN.top + plotH;
  const maxValue = points.reduce((m, p) => Math.max(m, p.value), 0);
  const scale = niceScale(maxValue, 4, integer);
  const band = points.length > 0 ? plotW / points.length : plotW;
  const gap = Math.max(2, Math.min(band * 0.3, 12));
  const barW = Math.max(1, band - gap);
  const y = (value: number) => base - (value / scale.max) * plotH;
  const xOf = (index: number) => MARGIN.left + index * band + (band - barW) / 2;
  const labels = new Set(labelIndexes(points.length, width < 480 ? 4 : 6));
  const summary = describeSeries(title, points, format);

  const activePoint = active !== null ? points[active] : undefined;
  const tooltipLeft = active !== null ? ((MARGIN.left + (active + 0.5) * band) / width) * 100 : 0;
  const tooltipTop = activePoint ? (y(activePoint.value) / height) * 100 : 0;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    const last = points.length - 1;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = active === null ? 0 : Math.min(last, active + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = active === null ? last : Math.max(0, active - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else if (event.key === 'Escape') {
      setActive(null);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    setActive(next);
  };

  return (
    <div className={styles.root}>
      <div
        ref={containerRef}
        className={cn(styles.plot, busy && styles.busy)}
        tabIndex={points.length > 0 ? 0 : undefined}
        aria-describedby={hintId}
        aria-label={t('adminStats.chartLabel', { title })}
        role="group"
        onKeyDown={onKeyDown}
        onFocus={() => setActive((current) => current ?? (points.length > 0 ? points.length - 1 : null))}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        <svg
          className={styles.svg}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={summary}
        >
          <g aria-hidden="true">
            {scale.ticks.map((tick) => (
              <g key={tick}>
                <line
                  className={tick === 0 ? styles.baseline : styles.grid}
                  x1={MARGIN.left}
                  x2={MARGIN.left + plotW}
                  y1={y(tick)}
                  y2={y(tick)}
                />
                <text className={styles.axisLabel} x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                  {formatCompact(tick)}
                </text>
              </g>
            ))}
            {points.map((point, index) =>
              labels.has(index) ? (
                <text
                  key={point.date}
                  className={styles.axisLabel}
                  x={MARGIN.left + (index + 0.5) * band}
                  y={base + 18}
                  textAnchor="middle"
                >
                  {formatDay(point.date)}
                </text>
              ) : null,
            )}
            {points.map((point, index) => (
              <path
                key={point.date}
                className={cn(styles.bar, styles[tone], active === index && styles.barActive)}
                d={barPath(xOf(index), y(point.value), barW, base)}
              />
            ))}
            {points.map((point, index) => (
              <rect
                key={point.date}
                className={styles.hit}
                x={MARGIN.left + index * band}
                y={MARGIN.top}
                width={band}
                height={plotH}
                onPointerMove={() => setActive(index)}
                onPointerDown={() => setActive(index)}
              />
            ))}
          </g>
        </svg>
        {activePoint ? (
          <div
            className={cn(styles.tooltip, tooltipTop < 35 && styles.tooltipInside)}
            style={{ left: `${Math.min(92, Math.max(8, tooltipLeft))}%`, top: `${tooltipTop}%` }}
            aria-hidden="true"
          >
            <span className={styles.tooltipValue}>{format(activePoint.value)}</span>
            <span className={styles.tooltipLabel}>{formatDayLong(activePoint.date)}</span>
          </div>
        ) : null}
      </div>
      <p id={hintId} className="visually-hidden">
        {t('adminStats.chartHint')}
      </p>
      <p className="visually-hidden" aria-live="polite">
        {activePoint ? `${formatDayLong(activePoint.date)}: ${format(activePoint.value)}` : ''}
      </p>

      <div className={styles.footer}>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showTable}
          aria-controls={tableId}
          iconLeft={<Icon name={showTable ? 'chevronUp' : 'chevronDown'} size={16} />}
          onClick={() => setShowTable((v) => !v)}
        >
          {showTable ? t('adminStats.hideTable') : t('adminStats.showTable')}
        </Button>
      </div>
      <div id={tableId} hidden={!showTable}>
        {showTable ? (
          <div className={styles.tableWrap}>
            <Table caption={t('adminStats.byDay', { title })} captionHidden dense>
              <thead>
                <tr>
                  <th scope="col">{t('adminStats.day')}</th>
                  <th scope="col" className={tableCell.num}>
                    {title}
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.date}>
                    <th scope="row" className={styles.tableDay}>
                      {formatDayLong(point.date)}
                    </th>
                    <td className={tableCell.num}>{format(point.value)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : null}
      </div>
    </div>
  );
}
