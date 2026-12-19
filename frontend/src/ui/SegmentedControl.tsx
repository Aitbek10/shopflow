import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import styles from './SegmentedControl.module.css';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group (required). */
  label: string;
  fullWidth?: boolean;
  /** Horizontal scroll instead of wrapping (many options on phones). */
  scrollable?: boolean;
  className?: string;
}

/**
 * Single-choice segmented control (role="radiogroup"): arrow keys move the selection,
 * only the selected option is in the tab order. Good for status filters / sort / view tabs.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  fullWidth = false,
  scrollable = false,
  className,
}: SegmentedControlProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.filter((o) => !o.disabled);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key) || enabled.length === 0) return;
    event.preventDefault();
    const idx = enabled.findIndex((o) => o.value === value);
    let next = idx;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (idx + 1) % enabled.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (idx - 1 + enabled.length) % enabled.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = enabled.length - 1;
    const option = enabled[next];
    onChange(option.value);
    const i = options.indexOf(option);
    refs.current[i]?.focus();
  };

  const hasSelected = options.some((o) => o.value === value);

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(styles.group, fullWidth && styles.fullWidth, scrollable && styles.scroll, className)}
    >
      {options.map((option, i) => {
        const checked = option.value === value;
        const focusable = checked || (!hasSelected && i === 0);
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={focusable ? 0 : -1}
            disabled={option.disabled}
            className={styles.option}
            onClick={() => onChange(option.value)}
            onKeyDown={onKeyDown}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
