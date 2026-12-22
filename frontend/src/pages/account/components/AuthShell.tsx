import type { ReactNode } from 'react';
import { useI18n } from '../../../i18n';
import { Card, Icon, PageHeader } from '../../../ui';
import styles from './AuthShell.module.css';

export interface AuthShellProps {
  title: string;
  description?: ReactNode;
  /** Notice above the form card (e.g. "Log in to check out"). */
  notice?: ReactNode;
  children: ReactNode;
  /** Links under the card ("No account yet? Sign up"). */
  footer?: ReactNode;
  /** Extra block (e.g. the one-click demo login): under the footer, beside the form on wide screens. */
  aside?: ReactNode;
}

/** Narrow centered column for the login / register forms. */
export function AuthShell({ title, description, notice, children, footer, aside }: AuthShellProps) {
  const { t } = useI18n();
  return (
    <div className="container page">
      <div className={styles.column}>
        <div className={styles.main}>
          <PageHeader title={title} description={description} />
          {notice ? <div className={styles.notice}>{notice}</div> : null}
          <Card padding="lg">{children}</Card>
          {footer ? <div className={styles.footer}>{footer}</div> : null}
        </div>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
        <p className={styles.demo}>
          <Icon name="info" size={16} />
          <span>{t('demo.authNote')}</span>
        </p>
      </div>
    </div>
  );
}
