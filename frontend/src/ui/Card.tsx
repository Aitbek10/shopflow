import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';
import styles from './Card.module.css';

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Element to render (div, section, article, li...). Default "div". */
  as?: ElementType;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Hover lift + stronger shadow (product cards). */
  interactive?: boolean;
  /** Optional heading row. */
  title?: ReactNode;
  /** Heading level for `title`. Default h2. */
  titleAs?: 'h2' | 'h3' | 'h4';
  actions?: ReactNode;
}

const PAD = { none: styles.padNone, sm: styles.padSm, md: styles.padMd, lg: styles.padLg };

export function Card({
  as: Tag = 'div',
  padding = 'md',
  interactive = false,
  title,
  titleAs: TitleTag = 'h2',
  actions,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag className={cn(styles.card, PAD[padding], interactive && styles.interactive, className)} {...rest}>
      {title || actions ? (
        <div className={styles.header}>
          {title ? <TitleTag className={styles.title}>{title}</TitleTag> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
