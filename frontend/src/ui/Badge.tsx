import type { HTMLAttributes } from 'react';
import type { OrderStatus } from '../api/types';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { ORDER_STATUS_TONES } from '../lib/orderStatus';
import styles from './Badge.module.css';

export type BadgeTone =
  | 'neutral'
  | 'accent'
  | 'teal'
  | 'amber'
  | 'warning'
  | 'blue'
  | 'info'
  | 'green'
  | 'success'
  | 'gray'
  | 'danger'
  | 'solid';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: 'sm' | 'md';
  /** Leading colored dot. */
  dot?: boolean;
}

export function Badge({ tone = 'neutral', size = 'sm', dot = false, className, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(styles.badge, styles[tone], size === 'md' && styles.md, dot && styles.dot, className)}
      {...rest}
    />
  );
}

export interface OrderStatusBadgeProps {
  status: OrderStatus;
  size?: 'sm' | 'md';
  className?: string;
}

/** pending "Ожидает оплаты" (amber), paid (teal), shipped (blue), delivered (green), cancelled (gray). */
export function OrderStatusBadge({ status, size = 'sm', className }: OrderStatusBadgeProps) {
  const { t } = useI18n();
  return (
    <Badge tone={ORDER_STATUS_TONES[status]} size={size} dot className={className}>
      {t(`orderStatus.${status}`)}
    </Badge>
  );
}
