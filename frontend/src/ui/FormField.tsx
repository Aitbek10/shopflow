import { useId, useMemo, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import styles from './FormField.module.css';
import { FormFieldContext } from './formFieldContext';
import { Icon } from './Icon';

export interface FormFieldProps {
  label: ReactNode;
  /** The control: <Input/>, <Textarea/>, <Select/>... It receives id/aria-* automatically. */
  children: ReactNode;
  hint?: ReactNode;
  /** Error message (e.g. ApiError.fieldErrors.email). Sets aria-invalid on the control. */
  error?: string | null;
  required?: boolean;
  /** Shows "(необязательно)" next to the label. */
  optional?: boolean;
  disabled?: boolean;
  /** Explicit control id (otherwise generated). */
  id?: string;
  /** Visually hide the label (still accessible). */
  hideLabel?: boolean;
  className?: string;
}

/** Label + control + hint + error with id / aria-describedby / aria-invalid wiring. */
export function FormField({
  label,
  children,
  hint,
  error,
  required = false,
  optional = false,
  disabled = false,
  id,
  hideLabel = false,
  className,
}: FormFieldProps) {
  const { t } = useI18n();
  const generated = useId();
  const controlId = id ?? `field-${generated}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const value = useMemo(
    () => ({ id: controlId, describedBy, invalid: Boolean(error), required, disabled }),
    [controlId, describedBy, error, required, disabled],
  );

  return (
    <div className={cn(styles.field, className)}>
      <label htmlFor={controlId} className={cn(styles.label, hideLabel && 'visually-hidden')}>
        {label}
        {required ? (
          <span className={styles.required} aria-hidden="true">
            *
          </span>
        ) : null}
        {optional ? <span className={styles.optional}>{t('ui.optional')}</span> : null}
      </label>
      <FormFieldContext.Provider value={value}>{children}</FormFieldContext.Provider>
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.error}>
          <Icon name="alertCircle" size={14} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
