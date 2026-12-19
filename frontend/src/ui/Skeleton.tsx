import type { CSSProperties } from 'react';
import { cn } from '../lib/cn';
import styles from './Skeleton.module.css';

export interface SkeletonProps {
  variant?: 'rect' | 'text' | 'circle';
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
  /** Render N text lines (last one shorter). */
  lines?: number;
  radius?: CSSProperties['borderRadius'];
  className?: string;
  style?: CSSProperties;
}

/** Decorative loading placeholder (aria-hidden). Put a Spinner/visually-hidden "Загрузка…" nearby for SR users. */
export function Skeleton({ variant = 'rect', width, height, lines, radius, className, style }: SkeletonProps) {
  if (lines && lines > 1) {
    return (
      <span className={cn(styles.lines, className)} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <span
            key={i}
            className={cn(styles.skeleton, styles.text)}
            style={{ width: i === lines - 1 ? '60%' : '100%' }}
          />
        ))}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(styles.skeleton, variant !== 'rect' && styles[variant], className)}
      style={{
        width: width ?? (variant === 'text' ? '100%' : undefined),
        height: height ?? (variant === 'text' ? undefined : '1rem'),
        borderRadius: radius,
        ...style,
      }}
    />
  );
}
