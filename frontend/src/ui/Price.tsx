import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { formatMoney } from '../lib/format';
import styles from './Price.module.css';

export interface PriceProps {
  /** Decimal string from the API ("24990.00") or a number. */
  value: string | number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  muted?: boolean;
  className?: string;
}

/** Formatted money via Intl (currency from VITE_CURRENCY, default RUB): "24 990 ₽" / "₽24,990". */
export function Price({ value, size = 'md', muted = false, className }: PriceProps) {
  const { lang } = useI18n();
  return (
    <data value={String(value)} className={cn(styles.price, styles[size], muted && styles.muted, className)}>
      {formatMoney(value, lang)}
    </data>
  );
}
