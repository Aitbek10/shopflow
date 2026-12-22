import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import styles from './Spinner.module.css';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  /** Screen-reader text. Default "Загрузка…". */
  label?: string;
  /** Show the label visibly next to the spinner. */
  showLabel?: boolean;
  /** Fill the available width with a min height (page/section loading). */
  centered?: boolean;
  className?: string;
}

export function Spinner({
  size = 'md',
  label,
  showLabel = false,
  centered = false,
  className,
}: SpinnerProps) {
  const { t } = useI18n();
  return (
    <span role="status" className={cn(styles.root, centered && styles.centered, className)}>
      <span className={cn(styles.circle, styles[size])} aria-hidden="true" />
      <span className={showLabel ? undefined : 'visually-hidden'}>{label ?? t('ui.loading')}</span>
    </span>
  );
}
