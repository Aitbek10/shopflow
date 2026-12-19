import type { ReactNode } from 'react';
import { Card, Icon, PageHeader } from '../../../ui';
import styles from './AuthShell.module.css';

export interface AuthShellProps {
  title: string;
  description?: ReactNode;
  /** Notice above the form card (e.g. "Войдите, чтобы оформить заказ"). */
  notice?: ReactNode;
  children: ReactNode;
  /** Links under the card ("Нет аккаунта? Зарегистрироваться"). */
  footer?: ReactNode;
}

/** Narrow centered column for the login / register forms. */
export function AuthShell({ title, description, notice, children, footer }: AuthShellProps) {
  return (
    <div className="container page">
      <div className={styles.column}>
        <PageHeader title={title} description={description} />
        {notice ? <div className={styles.notice}>{notice}</div> : null}
        <Card padding="lg">{children}</Card>
        {footer ? <div className={styles.footer}>{footer}</div> : null}
        <p className={styles.demo}>
          <Icon name="info" size={16} />
          <span>
            Это учебный демо-проект: можно указать вымышленный email — письма не отправляются, оплата не
            принимается. Не используйте пароль от других сервисов.
          </span>
        </p>
      </div>
    </div>
  );
}
