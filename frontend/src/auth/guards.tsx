import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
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
  return (
    <div className="container page">
      <Spinner centered size="lg" label="Проверяем вход…" />
    </div>
  );
}

function GuardError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="container page">
      <ErrorState title="Не удалось проверить вход" error={error} onRetry={onRetry} />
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
          title="Доступ только для администраторов"
          description="Эта часть демо-проекта доступна только учётной записи администратора."
          action={<LinkButton to="/">На главную</LinkButton>}
        />
      </div>
    );
  }
  return children ?? <Outlet />;
}
