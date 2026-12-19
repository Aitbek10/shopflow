import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn';
import styles from './FormField.module.css';
import { useFormField } from './formFieldContext';
import { Icon } from './Icon';

type ControlSize = 'sm' | 'md' | 'lg';

function useControlProps<T extends { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: unknown; required?: boolean; disabled?: boolean }>(
  props: T,
  invalid: boolean | undefined,
) {
  const field = useFormField();
  return {
    id: props.id ?? field?.id,
    'aria-describedby': props['aria-describedby'] ?? field?.describedBy,
    'aria-invalid': (invalid ?? field?.invalid) ? true : undefined,
    required: props.required ?? field?.required,
    disabled: props.disabled ?? field?.disabled,
  };
}

export interface InputProps extends Omit<ComponentPropsWithRef<'input'>, 'size'> {
  size?: ControlSize;
  /** Marks the control invalid (FormField does this automatically when it has an error). */
  invalid?: boolean;
  /** Decorative icon inside the field on the left. */
  iconLeft?: ReactNode;
  /** Element inside the field on the right (e.g. a clear/show-password IconButton). */
  endAdornment?: ReactNode;
}

export function Input({ size = 'md', invalid, iconLeft, endAdornment, className, ...rest }: InputProps) {
  const wiring = useControlProps(rest, invalid);
  const input = (
    <input
      {...rest}
      {...wiring}
      className={cn(styles.control, size !== 'md' && styles[size], !iconLeft && !endAdornment && className)}
    />
  );
  if (!iconLeft && !endAdornment) return input;
  return (
    <div
      className={cn(
        styles.inputWrap,
        iconLeft && styles.hasIconLeft,
        endAdornment && styles.hasIconRight,
        className,
      )}
    >
      {iconLeft ? <span className={styles.iconLeft}>{iconLeft}</span> : null}
      {input}
      {endAdornment ? <span className={styles.iconRight}>{endAdornment}</span> : null}
    </div>
  );
}

export interface TextareaProps extends ComponentPropsWithRef<'textarea'> {
  invalid?: boolean;
}

export function Textarea({ invalid, className, rows = 4, ...rest }: TextareaProps) {
  const wiring = useControlProps(rest, invalid);
  return (
    <textarea rows={rows} {...rest} {...wiring} className={cn(styles.control, styles.textarea, className)} />
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<ComponentPropsWithRef<'select'>, 'size'> {
  size?: ControlSize;
  invalid?: boolean;
  /** Options; alternatively pass <option> children. */
  options?: SelectOption[];
  /** Adds a first empty option with this label (value ""). */
  placeholder?: string;
}

export function Select({
  size = 'md',
  invalid,
  options,
  placeholder,
  className,
  children,
  ...rest
}: SelectProps) {
  const wiring = useControlProps(rest, invalid);
  return (
    <div className={cn(styles.selectWrap, className)}>
      <select {...rest} {...wiring} className={cn(styles.control, styles.select, size !== 'md' && styles[size])}>
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options?.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
      <span className={styles.selectChevron}>
        <Icon name="chevronDown" size={16} />
      </span>
    </div>
  );
}

export interface CheckboxProps extends Omit<ComponentPropsWithRef<'input'>, 'type' | 'size'> {
  label: ReactNode;
  description?: ReactNode;
}

export function Checkbox({ label, description, className, ...rest }: CheckboxProps) {
  return (
    <label className={cn(styles.check, className)}>
      <input type="checkbox" className={styles.checkbox} {...rest} />
      <span className={styles.checkText}>
        <span>{label}</span>
        {description ? <span className={styles.checkDescription}>{description}</span> : null}
      </span>
    </label>
  );
}

export interface SwitchProps extends Omit<ComponentPropsWithRef<'input'>, 'type' | 'size' | 'onChange'> {
  label: ReactNode;
  description?: ReactNode;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: ComponentPropsWithRef<'input'>['onChange'];
}

/** Toggle switch (native checkbox with role="switch"). */
export function Switch({ label, description, className, onCheckedChange, onChange, ...rest }: SwitchProps) {
  return (
    <label className={cn(styles.check, className)}>
      <input
        type="checkbox"
        role="switch"
        className={styles.switchInput}
        onChange={(e) => {
          onChange?.(e);
          onCheckedChange?.(e.target.checked);
        }}
        {...rest}
      />
      <span className={styles.switchTrack} aria-hidden="true" />
      <span className={styles.checkText}>
        <span>{label}</span>
        {description ? <span className={styles.checkDescription}>{description}</span> : null}
      </span>
    </label>
  );
}
