import type { ReactNode, TableHTMLAttributes } from 'react';
import { cn } from '../lib/cn';
import styles from './Table.module.css';

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  /** Visible caption (or pass `captionHidden` for an SR-only caption). */
  caption?: ReactNode;
  captionHidden?: boolean;
  dense?: boolean;
  /** Minimum table width before horizontal scrolling kicks in (default 640px). */
  minWidth?: number | string;
  children: ReactNode;
}

/**
 * Admin data table: scroll wrapper + styled <table>. Children are <thead>/<tbody>.
 * Cell helpers: import { tableCell } from '../ui' -> tableCell.num / actions / nowrap / muted / empty.
 */
export function Table({ caption, captionHidden = false, dense = false, minWidth, className, children, style, ...rest }: TableProps) {
  return (
    <div className={styles.wrap} role="region" aria-label={typeof caption === 'string' ? caption : undefined} tabIndex={0}>
      <table
        className={cn(styles.table, dense && styles.dense, className)}
        style={minWidth !== undefined ? { minWidth, ...style } : style}
        {...rest}
      >
        {caption ? (
          <caption className={cn(styles.caption, captionHidden && 'visually-hidden')}>{caption}</caption>
        ) : null}
        {children}
      </table>
    </div>
  );
}
