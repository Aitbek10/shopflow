import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, errorMessage } from '../api/client';
import type { DemoLoginRole } from '../api/types';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { focusMain } from '../lib/focusMain';
import { queryKeys } from '../lib/queryKeys';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Alert } from '../ui/States';
import { useToast } from '../ui/toastContext';
import { useAuth } from './AuthContext';
import styles from './DemoLoginActions.module.css';
import { useDemoLoginEnabled } from './useDemoLoginStatus';

export interface DemoLoginActionsProps {
  /** Section title (default "Быстрый демо-вход"). */
  title?: string;
  headingAs?: 'h2' | 'h3';
  description?: ReactNode;
  /** Where the demo shopper goes after login (default "/"). The demo admin always goes to /admin. */
  customerTarget?: string;
  /** "card": framed block (login page); "plain": no frame (inside another section). */
  variant?: 'card' | 'plain';
  /**
   * Called with true when a demo login starts and with false when it fails (the login page must
   * not redirect meanwhile). After a success it stays pending: the navigation below may still be
   * loading the target page.
   */
  onPendingChange?: (pending: boolean) => void;
  className?: string;
}

/**
 * One-click demo access for portfolio visitors: a personal temporary demo shopper or the shared
 * read-only demo admin. Rendered only when the backend has the demo login enabled.
 */
export function DemoLoginActions({
  title,
  headingAs: Heading = 'h2',
  description,
  customerTarget = '/',
  variant = 'card',
  onPendingChange,
  className,
}: DemoLoginActionsProps) {
  const { t } = useI18n();
  const enabled = useDemoLoginEnabled();
  const { demoLogin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<DemoLoginRole | null>(null);
  const [error, setError] = useState<unknown>(null);
  const headingId = useId();
  const customerHintId = useId();
  const adminHintId = useId();

  if (!enabled) return null;

  const start = async (role: DemoLoginRole) => {
    if (pending) return;
    setPending(role);
    setError(null);
    onPendingChange?.(true);
    try {
      await demoLogin(role);
      if (role === 'admin') {
        toast.info(t('demo.loginAsAdminDone'));
        navigate('/admin', { replace: true });
      } else {
        toast.success(t('demo.loginAsCustomerDone'));
        navigate(customerTarget, { replace: true });
      }
      // These buttons are gone for logged-in visitors.
      focusMain();
    } catch (e) {
      setError(e);
      // 404: switched off meanwhile -> hide the actions on the next status check.
      if (e instanceof ApiError && e.status === 404) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.demoLogin });
      }
      setPending(null);
      onPendingChange?.(false);
    }
  };

  return (
    <section
      className={cn(styles.root, variant === 'card' ? styles.card : styles.plain, className)}
      aria-labelledby={headingId}
      aria-busy={pending !== null || undefined}
    >
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden="true">
          <Icon name="sparkles" size={20} />
        </span>
        <div className={styles.text}>
          <Heading id={headingId} className={styles.title}>
            {title ?? t('demo.loginTitle')}
          </Heading>
          <p className={styles.description}>{description ?? t('demo.loginText')}</p>
        </div>
      </div>

      <div className={styles.actions}>
        <div className={styles.action}>
          <Button
            fullWidth
            iconLeft={<Icon name="user" size={18} />}
            loading={pending === 'customer'}
            loadingLabel={t('demo.loginAsCustomerPending')}
            disabled={pending !== null}
            aria-describedby={customerHintId}
            onClick={() => void start('customer')}
          >
            {t('demo.loginAsCustomer')}
          </Button>
          <p id={customerHintId} className={styles.hint}>
            {t('demo.loginAsCustomerHint')}
          </p>
        </div>
        <div className={styles.action}>
          <Button
            variant="secondary"
            fullWidth
            iconLeft={<Icon name="shield" size={18} />}
            loading={pending === 'admin'}
            loadingLabel={t('demo.loginAsAdminPending')}
            disabled={pending !== null}
            aria-describedby={adminHintId}
            onClick={() => void start('admin')}
          >
            {t('demo.loginAsAdmin')}
          </Button>
          <p id={adminHintId} className={styles.hint}>
            {t('demo.loginAsAdminHint')}
          </p>
        </div>
      </div>

      {error ? (
        <Alert tone="danger" role="alert">
          {errorMessage(error)}
        </Alert>
      ) : null}
    </section>
  );
}
