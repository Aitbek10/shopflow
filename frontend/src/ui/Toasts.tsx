import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { Button, IconButton } from './Button';
import { Icon, type IconName } from './Icon';
import { ToastContext, type ToastApi, type ToastItem, type ToastOptions, type ToastTone } from './toastContext';
import styles from './Toasts.module.css';

const ICONS: Record<ToastTone, IconName> = {
  success: 'checkCircle',
  error: 'alertCircle',
  info: 'info',
  warning: 'alert',
};

const MAX_TOASTS = 4;

function Toast({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  const { t } = useI18n();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!toast.duration || paused) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.duration, paused, onDismiss]);

  return (
    <li
      className={cn(styles.toast, styles[toast.tone])}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon name={ICONS[toast.tone]} size={20} />
      <div className={styles.body}>
        {toast.title ? <p className={styles.title}>{toast.title}</p> : null}
        <p>{toast.message}</p>
        {toast.action ? (
          <div className={styles.action}>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                toast.action?.onClick();
                onDismiss(toast.id);
              }}
            >
              {toast.action.label}
            </Button>
          </div>
        ) : null}
      </div>
      <IconButton
        label={t('ui.closeNotification')}
        icon={<Icon name="close" size={16} />}
        size="sm"
        onClick={() => onDismiss(toast.id)}
      />
    </li>
  );
}

export interface ToastProviderProps {
  children: ReactNode;
}

/**
 * Toast notifications. Polite live region for success/info, assertive for errors/warnings.
 * Use via `const toast = useToast(); toast.success(translate('cart.cleared'))`. A toast keeps the
 * language it was shown in.
 */
export function ToastProvider({ children }: ToastProviderProps) {
  const { t } = useI18n();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    const tone = options.tone ?? 'info';
    const item: ToastItem = {
      id,
      tone,
      message: options.message,
      title: options.title,
      action: options.action,
      duration: options.duration ?? (tone === 'error' || tone === 'warning' ? 7000 : 5000),
    };
    setToasts((list) => {
      // Skip exact duplicates that are still visible.
      if (list.some((t) => t.message === item.message && t.tone === item.tone)) return list;
      return [...list, item].slice(-MAX_TOASTS);
    });
    return id;
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, title) => show({ message, title, tone: 'success' }),
      error: (message, title) => show({ message, title, tone: 'error' }),
      info: (message, title) => show({ message, title, tone: 'info' }),
      warning: (message, title) => show({ message, title, tone: 'warning' }),
      dismiss,
      clear: () => setToasts([]),
    }),
    [show, dismiss],
  );

  const polite = toasts.filter((item) => item.tone === 'success' || item.tone === 'info');
  const assertive = toasts.filter((item) => item.tone === 'error' || item.tone === 'warning');

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section className={styles.region} aria-label={t('ui.notifications')}>
        <ol className={styles.list} aria-live="assertive" aria-relevant="additions text">
          {assertive.map((item) => (
            <Toast key={item.id} toast={item} onDismiss={dismiss} />
          ))}
        </ol>
        <ol className={styles.list} aria-live="polite" aria-relevant="additions text">
          {polite.map((item) => (
            <Toast key={item.id} toast={item} onDismiss={dismiss} />
          ))}
        </ol>
      </section>
    </ToastContext.Provider>
  );
}
