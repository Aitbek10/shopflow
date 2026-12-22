import type { ComponentPropsWithRef, ReactNode, Ref } from 'react';
import { Link, type LinkProps } from 'react-router';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import styles from './Button.module.css';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Icon/element before the label. */
  iconLeft?: ReactNode;
  /** Icon/element after the label. */
  iconRight?: ReactNode;
}

export interface ButtonProps extends CommonProps, ComponentPropsWithRef<'button'> {
  /** Shows a spinner, disables the button and sets aria-busy. */
  loading?: boolean;
  /** Screen-reader text while loading (default "Подождите…"). */
  loadingLabel?: string;
}

function classes(variant: ButtonVariant, size: ButtonSize, fullWidth?: boolean, extra?: string) {
  return cn(
    styles.button,
    styles[variant],
    size !== 'md' && styles[size],
    fullWidth && styles.fullWidth,
    extra,
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  iconLeft,
  iconRight,
  loading = false,
  loadingLabel,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const { t } = useI18n();
  return (
    <button
      type={type}
      className={classes(variant, size, fullWidth, cn(loading && styles.loading, className))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <span className={styles.content}>
        {iconLeft}
        {children}
        {iconRight}
      </span>
      {loading ? (
        <span className={styles.spinner}>
          <Spinner size="sm" label={loadingLabel ?? t('ui.pleaseWait')} />
        </span>
      ) : null}
    </button>
  );
}

export interface LinkButtonProps extends CommonProps, LinkProps {
  ref?: Ref<HTMLAnchorElement>;
}

/** A react-router <Link> styled as a Button. */
export function LinkButton({
  variant = 'primary',
  size = 'md',
  fullWidth,
  iconLeft,
  iconRight,
  className,
  children,
  ...rest
}: LinkButtonProps) {
  return (
    <Link className={classes(variant, size, fullWidth, className)} {...rest}>
      <span className={styles.content}>
        {iconLeft}
        {children}
        {iconRight}
      </span>
    </Link>
  );
}

export interface IconButtonProps extends Omit<ButtonProps, 'children' | 'iconLeft' | 'iconRight'> {
  /** Accessible name (required): rendered as aria-label and title. */
  label: string;
  /** The icon element, e.g. <Icon name="close" />. */
  icon: ReactNode;
  round?: boolean;
  /** Optional overlay content such as a counter badge. */
  children?: ReactNode;
}

/** Square icon-only button with a required accessible label. */
export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  round = false,
  className,
  title,
  children,
  ...rest
}: IconButtonProps) {
  return (
    <Button
      variant={variant}
      size={size}
      aria-label={label}
      title={title ?? label}
      className={cn(styles.iconButton, round && styles.round, className)}
      {...rest}
    >
      {icon}
      {children}
    </Button>
  );
}
