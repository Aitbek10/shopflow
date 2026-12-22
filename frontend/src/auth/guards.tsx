import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useI18n } from '../i18n';
import { loginPath } from '../lib/navigation';
import { EmptyState, ErrorState } from '../ui/States';
import { LinkButton } from '../ui/Button';
import { Spinner } from '../ui/Spinner';
import { useAuth } from './AuthContext';

interface GuardProps {
  /** Rendered when allowed; defaults to <Outlet /> (use as a layout route). */
  children?: ReactNode;
}

function GuardLoading() {
  const { t } = useI18n();
  return (
    <div className="container page">
      <Spinner centered size="lg" label={t('common.checkingSession')} />
    </div>
  );
}

function GuardError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="container page">
      <ErrorState title={t('layout.guardErrorTitle')} error={error} onRetry={onRetry} />
    </div>
  );
}

/** Requires a logged-in user; otherwise redirects to /login?next=<current path>. */
export function RequireAuth({ children }: GuardProps) {
  const { status, error, refreshUser } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <GuardLoading />;
  if (status === 'error') return <GuardError error={error} onRetry={() => void refreshUser()} />;
  if (status === 'anonymous') {
    return <Navigate to={loginPath(location.pathname + location.search)} replace />;
  }
  return children ?? <Outlet />;
}

/** Requires an admin; anonymous users go to login, customers see a "no access" state. */
export function RequireAdmin({ children }: GuardProps) {
  const { t } = useI18n();
  const { status, isAdmin, error, refreshUser } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <GuardLoading />;
  if (status === 'error') return <GuardError error={error} onRetry={() => void refreshUser()} />;
  if (status === 'anonymous') {
    return <Navigate to={loginPath(location.pathname + location.search)} replace />;
  }
  if (!isAdmin) {
    return (
      <div className="container page">
        <EmptyState
          icon="shield"
          title={t('layout.adminsOnlyTitle')}
          description={t('layout.adminsOnlyText')}
          action={<LinkButton to="/">{t('common.toHome')}</LinkButton>}
        />
      </div>
    );
  }
  return children ?? <Outlet />;
}
