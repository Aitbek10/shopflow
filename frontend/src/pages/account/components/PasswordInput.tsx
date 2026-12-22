import { useState } from 'react';
import { useI18n } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { Input, type InputProps } from '../../../ui';
import styles from './PasswordInput.module.css';

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed ? <path d="M4 4l16 16" /> : null}
    </svg>
  );
}

export type PasswordInputProps = Omit<InputProps, 'type' | 'endAdornment' | 'iconLeft'>;

/** Password field with a show/hide toggle. Use inside <FormField> (id/aria wiring is automatic). */
export function PasswordInput({ className, ...rest }: PasswordInputProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const label = t(visible ? 'auth.hidePassword' : 'auth.showPassword');
  return (
    <div className={cn(styles.wrap, className)}>
      <Input
        {...rest}
        className={styles.input}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        aria-label={label}
        title={label}
        disabled={rest.disabled}
      >
        <EyeIcon crossed={visible} />
      </button>
    </div>
  );
}
