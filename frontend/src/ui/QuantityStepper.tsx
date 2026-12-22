import { useState, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { Icon } from './Icon';
import styles from './QuantityStepper.module.css';

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  /** Upper bound (e.g. Math.min(stock, 100)). */
  max?: number;
  disabled?: boolean;
  size?: 'sm' | 'md';
  /** Accessible label of the number input. Default "Количество". */
  label?: string;
  id?: string;
  className?: string;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}

/** − [n] + control. Typed values are committed (clamped) on blur / Enter. */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 100,
  disabled = false,
  size = 'md',
  label,
  id,
  className,
}: QuantityStepperProps) {
  const { t } = useI18n();
  const accessibleLabel = label ?? t('common.quantity');
  const [draft, setDraft] = useState<string | null>(null);
  const upper = Math.max(min, max);

  const commit = (raw: string) => {
    setDraft(null);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    const next = clamp(parsed, min, upper);
    if (next !== value) onChange(next);
  };

  const step = (delta: number) => {
    const next = clamp(value + delta, min, upper);
    if (next !== value) onChange(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit(e.currentTarget.value);
    } else if (e.key === 'Escape') {
      setDraft(null);
    }
  };

  return (
    <div className={cn(styles.stepper, size === 'sm' && styles.sm, className)} role="group" aria-label={accessibleLabel}>
      <button
        type="button"
        className={styles.btn}
        onClick={() => step(-1)}
        disabled={disabled || value <= min}
        aria-label={t('ui.decreaseQuantity')}
      >
        <Icon name="minus" size={16} />
      </button>
      <input
        id={id}
        className={styles.input}
        type="number"
        inputMode="numeric"
        min={min}
        max={upper}
        step={1}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={disabled}
        aria-label={accessibleLabel}
      />
      <button
        type="button"
        className={styles.btn}
        onClick={() => step(1)}
        disabled={disabled || value >= upper}
        aria-label={t('ui.increaseQuantity')}
      >
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}
