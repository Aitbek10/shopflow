import { useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { Button, IconButton } from './Button';
import { Icon } from './Icon';
import styles from './Modal.module.css';
import { useBodyScrollLock, useFocusTrap } from './useFocusTrap';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons row at the bottom. */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Element to focus when opened (default: first focusable). */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Close when clicking the backdrop. Default true. */
  closeOnOverlayClick?: boolean;
  /** Hide the × button. */
  hideCloseButton?: boolean;
  /** role="alertdialog" for confirmations. */
  role?: 'dialog' | 'alertdialog';
  className?: string;
}

/** Accessible modal dialog: portal, focus trap, Esc to close, scroll lock, focus restore. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  initialFocus,
  closeOnOverlayClick = true,
  hideCloseButton = false,
  role = 'dialog',
  className,
}: ModalProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useFocusTrap(dialogRef, open, { initialFocus, onEscape: onClose });
  useBodyScrollLock(open);

  if (!open) return null;

  return createPortal(
    <div
      className={styles.overlay}
      onMouseDown={(e) => {
        if (closeOnOverlayClick && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(styles.dialog, styles[size], className)}
      >
        <div className={styles.header}>
          <div>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className={styles.description}>
                {description}
              </p>
            ) : null}
          </div>
          {hideCloseButton ? null : (
            <IconButton label={t('ui.close')} icon={<Icon name="close" />} size="sm" onClick={onClose} />
          )}
        </div>
        {children ? <div className={styles.body}>{children}</div> : null}
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  /** Explanation of the consequences. */
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for destructive actions (red confirm button, focus starts on Cancel). */
  tone?: 'primary' | 'danger';
  /** Shows a spinner on the confirm button (keep the dialog open while the mutation runs). */
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onCancel}
      title={title}
      description={message}
      size="sm"
      role="alertdialog"
      initialFocus={tone === 'danger' ? cancelRef : confirmRef}
      closeOnOverlayClick={!loading}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            ref={confirmRef}
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel ?? t('ui.confirm')}
          </Button>
        </>
      }
    />
  );
}
