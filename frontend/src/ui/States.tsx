import type { ReactNode } from 'react';
import { errorMessage } from '../api/client';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import styles from './States.module.css';

export interface EmptyStateProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: IconName;
  /** Buttons / links. */
  action?: ReactNode;
  compact?: boolean;
  /** No border/background. */
  plain?: boolean;
  /** Heading level. Default h2. */
  headingAs?: 'h2' | 'h3';
  className?: string;
}

/** Friendly empty state ("Корзина пуста", "Ничего не найдено"...). */
export function EmptyState({
  title,
  description,
  icon = 'box',
  action,
  compact = false,
  plain = false,
  headingAs: Heading = 'h2',
  className,
}: EmptyStateProps) {
  return (
    <div className={cn(styles.state, compact && styles.compact, plain && styles.plain, className)}>
      <span className={styles.iconWrap}>
        <Icon name={icon} size={30} />
      </span>
      <Heading className={styles.title}>{title}</Heading>
      {description ? <p className={styles.description}>{description}</p> : null}
      {action ? <div className={styles.actions}>{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: ReactNode;
  /** An error (ApiError -> its message in the UI language) or a ready message. */
  error?: unknown;
  message?: ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  /** Extra actions next to "Повторить". */
  action?: ReactNode;
  compact?: boolean;
  headingAs?: 'h2' | 'h3';
  className?: string;
}

/** Error block with an optional "Повторить" button (role="alert"). */
export function ErrorState({
  title,
  error,
  message,
  onRetry,
  retrying = false,
  action,
  compact = false,
  headingAs: Heading = 'h2',
  className,
}: ErrorStateProps) {
  const { t } = useI18n();
  const text = message ?? (error !== undefined ? errorMessage(error) : t('ui.loadErrorHint'));
  return (
    <div role="alert" className={cn(styles.state, styles.error, compact && styles.compact, className)}>
      <span className={styles.iconWrap}>
        <Icon name="alertCircle" size={30} />
      </span>
      <Heading className={styles.title}>{title ?? t('ui.loadErrorTitle')}</Heading>
      <p className={styles.description}>{text}</p>
      {onRetry || action ? (
        <div className={styles.actions}>
          {onRetry ? (
            <Button
              variant="secondary"
              onClick={onRetry}
              loading={retrying}
              iconLeft={<Icon name="refresh" size={16} />}
            >
              {t('common.retry')}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

export type AlertTone = 'info' | 'warning' | 'success' | 'danger';

export interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Override the icon. */
  icon?: IconName;
  /** role="alert" for errors that appear dynamically; otherwise role="status" or none. */
  role?: 'alert' | 'status';
  className?: string;
}

const ALERT_ICONS: Record<AlertTone, IconName> = {
  info: 'info',
  warning: 'alert',
  success: 'checkCircle',
  danger: 'alertCircle',
};

/** Inline callout/notice (e.g. the demo-order notice on checkout, form-level errors). */
export function Alert({ tone = 'info', title, children, icon, role, className }: AlertProps) {
  return (
    <div role={role} className={cn(styles.alert, styles[tone], className)}>
      <Icon name={icon ?? ALERT_ICONS[tone]} size={20} />
      <div className={styles.alertBody}>
        {title ? <p className={styles.alertTitle}>{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  );
}
