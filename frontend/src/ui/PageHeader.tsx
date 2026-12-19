import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Breadcrumbs, type BreadcrumbItem } from './Breadcrumbs';
import styles from './PageHeader.module.css';

export interface PageHeaderProps {
  /** Rendered as the page's single <h1>. */
  title: ReactNode;
  description?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  /** Right-aligned actions (buttons). */
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, breadcrumbs, actions, className }: PageHeaderProps) {
  return (
    <header className={cn(styles.header, className)}>
      {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className={styles.row}>
        <div className={styles.text}>
          <h1 className={styles.title}>{title}</h1>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </header>
  );
}
